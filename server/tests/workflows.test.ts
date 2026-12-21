import { afterEach, describe, expect, it } from "bun:test"

import { db } from "@server/src/db/client"
import { runs, user, workflows } from "@server/src/db/schema"
import { failInterruptedRuns, runWorkflow } from "@server/src/runs/engine"
import { api, ok, request, workflowInput } from "@server/tests/request"
import { eq } from "drizzle-orm"

const created: string[] = []

const create = async (body = workflowInput()) => {
  const workflow = ok(await api.workflows.post(body))
  created.push(workflow.id)
  return workflow
}

const row = async (id: string) => {
  const [found] = await db.select().from(workflows).where(eq(workflows.id, id))
  if (!found) throw new Error(`Workflow ${id} not found`)
  return found
}

const resetBaseline = (id: string) =>
  db
    .update(workflows)
    .set({ baselinePending: false })
    .where(eq(workflows.id, id))

const shown = (run: { startedAt: string } | null | undefined) =>
  run ? new Date(run.startedAt).getTime() : null

afterEach(() =>
  Promise.all(
    created.splice(0).map(id => request("DELETE", `/api/workflows/${id}`))
  )
)

describe("saving a workflow", () => {
  it("ignores events from the disabled period without resetting an active timer", async () => {
    const { id } = await create()
    const endpoint = api.workflows({ id })
    await endpoint.patch({ enabled: true })
    await resetBaseline(id)
    await endpoint.patch({ enabled: true })
    expect((await row(id)).baselinePending).toBe(false)
    await endpoint.patch({ enabled: false })
    await endpoint.patch({ enabled: true })
    expect((await row(id)).baselinePending).toBe(true)
  })
  it("lists every error with its node and field", async () => {
    const body = workflowInput(0)
    body.graph.steps.push({
      id: "notify",
      type: "discord.post_message",
      params: { channelId: "1", content: "{{ later.message_id }}" }
    })
    const { status, error } = await api.workflows.post(body)
    expect(status).toBe(422)
    expect(error?.value).toEqual({
      message: "Invalid workflow",
      errors: [
        {
          nodeId: "notify",
          field: null,
          message: 'The id "notify" is used twice'
        },
        {
          nodeId: "trigger",
          field: "minutes",
          message: "Expected integer to be greater or equal to 1"
        },
        {
          nodeId: "notify",
          field: "content",
          message: '{{ later.message_id }} refers to an unknown step "later"'
        }
      ]
    })
  })

  it("reports a malformed id in the same format", async () => {
    const body = workflowInput()
    body.graph.steps[0] = {
      ...body.graph.steps[0],
      id: "My-Step"
    }
    const { status, error } = await api.workflows.post(body)
    expect(status).toBe(422)
    expect(error?.value).toMatchObject({
      errors: [
        {
          nodeId: "My-Step",
          field: null,
          message:
            'The id "My-Step" must start with a lowercase letter and hold at most 64 lowercase letters, digits or _'
        }
      ]
    })
  })

  it("asks for a baseline poll when the trigger changes", async () => {
    const { id } = await create()
    await db
      .update(workflows)
      .set({ baselinePending: false })
      .where(eq(workflows.id, id))

    const renamed = { ...workflowInput(), name: "Renamed" }
    expect((await request("PUT", `/api/workflows/${id}`, renamed)).status).toBe(
      200
    )
    expect((await row(id)).baselinePending).toBe(false)

    expect(
      (await request("PUT", `/api/workflows/${id}`, workflowInput(10))).status
    ).toBe(200)
    expect((await row(id)).baselinePending).toBe(true)
  })
})

describe("updating a workflow", () => {
  it("asks for a baseline poll when only the trigger type changes", async () => {
    const { id } = await create()
    await resetBaseline(id)
    const body = workflowInput()
    body.graph.trigger.type = "gcalendar.event_starts_soon"
    body.graph.steps = []
    expect((await request("PUT", `/api/workflows/${id}`, body)).status).toBe(
      200
    )
    expect((await row(id)).baselinePending).toBe(true)
  })

  it("keeps the baseline when the trigger is unchanged", async () => {
    const { id } = await create()
    await resetBaseline(id)
    const body = workflowInput()
    body.graph.steps = []
    expect((await request("PUT", `/api/workflows/${id}`, body)).status).toBe(
      200
    )
    expect((await row(id)).baselinePending).toBe(false)
  })

  it("refuses an invalid graph without saving it", async () => {
    const { id } = await create()
    const { status, error } = await api.workflows({ id }).put(workflowInput(0))
    expect(status).toBe(422)
    expect(error?.value).toMatchObject({
      errors: [
        {
          nodeId: "trigger",
          field: "minutes",
          message: "Expected integer to be greater or equal to 1"
        }
      ]
    })
    expect((await row(id)).graph.trigger.params).toEqual({ minutes: 5 })
  })

  it("refuses keys the format doesn't declare", async () => {
    const body = {
      ...workflowInput(),
      graph: { ...workflowInput().graph, conditon: {} }
    }
    expect((await request("POST", "/api/workflows", body)).status).toBe(422)
  })
})

describe("running a workflow", () => {
  it("records the failing node and the missing key", async () => {
    const { id } = await create()
    const result = await runWorkflow(await row(id), {})
    const { data } = await api.runs({ id: result.id }).get()
    expect(data).toMatchObject({
      workflowId: id,
      status: "failed",
      failure: {
        nodeId: "notify",
        missingKey: "trigger.time",
        message: "Missing {{ trigger.time }}"
      },
      steps: [{ nodeId: "notify", status: "failed" }]
    })
  })

  it("lists runs newest first", async () => {
    const { id } = await create()
    const workflow = await row(id)
    const first = await runWorkflow(workflow, {})
    const second = await runWorkflow(workflow, { time: "09:00" })
    const listed = ok(await api.workflows({ id }).runs.get())
    expect(listed.map(run => run.id)).toEqual([second.id, first.id])
    expect(listed[0]?.failure?.message).toBe("Connect Discord first")
  })

  it("shows the newest run on each workflow", async () => {
    const { id, lastRun } = await create()
    const { id: idle } = await create()
    expect(lastRun).toBeNull()
    const workflow = await row(id)
    await runWorkflow(workflow, { time: "09:00" })
    await db.insert(runs).values({
      workflowId: id,
      status: "succeeded",
      startedAt: new Date("2020-01-01T00:00:00Z"),
      finishedAt: new Date("2020-01-01T00:00:01Z")
    })
    const newest = await runWorkflow(workflow, {})
    const [stored] = await db.select().from(runs).where(eq(runs.id, newest.id))
    const listed = ok(await api.workflows.get())
    expect(listed.find(item => item.id === id)?.lastRun?.status).toBe("failed")
    expect(shown(listed.find(item => item.id === id)?.lastRun)).toBe(
      stored?.startedAt.getTime() ?? 0
    )
    expect(listed.find(item => item.id === idle)?.lastRun).toBeNull()
    expect(shown(ok(await api.workflows({ id }).get()).lastRun)).toBe(
      stored?.startedAt.getTime() ?? 0
    )
  })

  it("fails runs left running by a stopped server", async () => {
    const { id } = await create()
    const [run] = await db.insert(runs).values({ workflowId: id }).returning()
    await failInterruptedRuns()
    const { data } = await api.runs({ id: run?.id ?? "" }).get()
    expect(data).toMatchObject({
      status: "failed",
      failure: { nodeId: null, message: "The server stopped during the run" }
    })
  })

  it("deletes runs with their workflow", async () => {
    const { id } = await create()
    const { id: runId } = await runWorkflow(await row(id), {})
    await request("DELETE", `/api/workflows/${id}`)
    expect(await db.select().from(runs).where(eq(runs.id, runId))).toEqual([])
  })
})

describe("another user's data", () => {
  it("is never visible or editable", async () => {
    await db
      .insert(user)
      .values({ id: "other", name: "Other", email: "owner@example.com" })
      .onConflictDoNothing()
    const [other] = await db
      .insert(workflows)
      .values({ ...workflowInput(), userId: "other" })
      .returning()
    if (!other) throw new Error("The workflow was not saved")
    const { id: runId } = await runWorkflow(other, {})
    const attempts = [
      ["GET", `/api/workflows/${other.id}`, undefined],
      ["PUT", `/api/workflows/${other.id}`, workflowInput()],
      ["PATCH", `/api/workflows/${other.id}`, { enabled: true }],
      ["DELETE", `/api/workflows/${other.id}`, undefined],
      ["GET", `/api/workflows/${other.id}/runs`, undefined],
      ["GET", `/api/runs/${runId}`, undefined]
    ] as const
    const statuses = await Promise.all(
      attempts.map(
        async ([method, path, body]) =>
          (await request(method, path, body)).status
      )
    )
    const listed = ok(await api.workflows.get())
    const [unchanged] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, other.id))
    await db.delete(workflows).where(eq(workflows.id, other.id))
    expect(statuses).toEqual([404, 404, 404, 404, 404, 404])
    expect(listed.map(workflow => workflow.id)).not.toContain(other.id)
    expect(unchanged).toEqual(other)
  })
})
