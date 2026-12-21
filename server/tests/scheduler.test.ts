import {
  afterAll,
  afterEach,
  describe,
  expect,
  it,
  setSystemTime
} from "bun:test"

import { db } from "@server/src/db/client"
import { events, runs, user, workflows } from "@server/src/db/schema"
import {
  failStaleRuns,
  isSchedulerHealthy,
  startScheduler,
  tick
} from "@server/src/runs/scheduler"
import {
  action,
  reaction,
  type Service,
  type TriggerEvent
} from "@server/src/services/define"
import { createRegistry } from "@server/src/services/registry"
import {
  lastDailyOccurrence,
  lastSlot,
  timer
} from "@server/src/services/timer"
import type { Graph } from "@server/src/workflows/schemas"
import { Type as t } from "@sinclair/typebox"
import { eq } from "drizzle-orm"

let pending: TriggerEvent[] = []
let polls = 0
const posted: string[] = []

const hook: Service = {
  id: "hook",
  name: "Hook",
  auth: "none",
  actions: [
    action({
      id: "hook.event",
      name: "Event",
      description: "Returns the queued events.",
      parameters: t.Object({ tag: t.Optional(t.String()) }),
      publishes: ["value"],
      poll: () => {
        polls += 1
        return Promise.resolve(pending)
      }
    }),
    action({
      id: "hook.broken",
      name: "Broken",
      description: "Always fails.",
      parameters: t.Object({}),
      publishes: [],
      poll: () => Promise.reject(new Error("Provider down"))
    })
  ],
  reactions: [
    reaction({
      id: "hook.post",
      name: "Post",
      description: "Records its text.",
      parameters: t.Object({ text: t.String() }),
      publishes: [],
      run: ({ text }) => {
        posted.push(text)
        return Promise.resolve({})
      }
    })
  ]
}

const registry = createRegistry([hook, timer])
const userId = `scheduler-${crypto.randomUUID()}`

await db.insert(user).values({
  id: userId,
  name: "Scheduler",
  email: `${userId}@example.com`
})

afterAll(() => db.delete(user).where(eq(user.id, userId)))

afterEach(async () => {
  setSystemTime()
  pending = []
  polls = 0
  posted.length = 0
  await db.delete(workflows).where(eq(workflows.userId, userId))
})

const graph = (type = "hook.event", params = {}): Graph => ({
  trigger: { id: "trigger", type, params },
  steps: [
    {
      id: "post",
      type: "hook.post",
      params: { text: "{{ trigger.value }}" }
    }
  ]
})

const create = async (value: Partial<typeof workflows.$inferInsert> = {}) => {
  const [created] = await db
    .insert(workflows)
    .values({ userId, name: "Test", enabled: true, graph: graph(), ...value })
    .returning()
  if (!created) throw new Error("The workflow was not created")
  return created
}

const event = (id: string) => ({ id, outputs: { value: id } })

const stored = async (workflowId: string) =>
  (
    await db
      .select({ eventId: events.eventId })
      .from(events)
      .where(eq(events.workflowId, workflowId))
  )
    .map(({ eventId }) => eventId)
    .toSorted()

const runCount = async (workflowId: string) =>
  (await db.select().from(runs).where(eq(runs.workflowId, workflowId))).length

const runById = async (id = "") =>
  (await db.select().from(runs).where(eq(runs.id, id)))[0]

const scheduled = () => tick({ registry, pollTimeoutMs: 100 })

describe("scheduler", () => {
  it("records the first poll without triggering", async () => {
    const workflow = await create()
    pending = [event("a"), event("b")]
    await scheduled()
    expect(posted).toEqual([])
    expect(await stored(workflow.id)).toEqual(["a", "b"])
    const [row] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, workflow.id))
    expect(row?.baselinePending).toBe(false)
    expect(await runCount(workflow.id)).toBe(0)
  })

  it("runs each new event once", async () => {
    const workflow = await create()
    pending = [event("a")]
    await scheduled()
    pending = [event("a"), event("b"), event("b"), event("c")]
    await scheduled()
    await scheduled()
    expect(posted).toEqual(["b", "c"])
    expect(await runCount(workflow.id)).toBe(2)
    const [run] = await db
      .select()
      .from(runs)
      .where(eq(runs.workflowId, workflow.id))
    expect(run?.status).toBe("succeeded")
  })

  it("keeps the baseline pending when the trigger changed during the poll", async () => {
    const workflow = await create()
    const original = hook.actions[0]
    if (!original) throw new Error("Missing action")
    const poll = original.poll
    original.poll = async (params, context) => {
      await db
        .update(workflows)
        .set({ graph: graph("hook.event", { tag: "new" }) })
        .where(eq(workflows.id, workflow.id))
      return poll(params, context)
    }
    try {
      await scheduled()
    } finally {
      original.poll = poll
    }
    const [row] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, workflow.id))
    expect(row?.baselinePending).toBe(true)
  })

  it("replaces old events on a new baseline", async () => {
    const workflow = await create()
    pending = [event("a")]
    await scheduled()
    await db
      .update(workflows)
      .set({ baselinePending: true })
      .where(eq(workflows.id, workflow.id))
    pending = [event("b")]
    await scheduled()
    expect(await stored(workflow.id)).toEqual(["b"])
    expect(posted).toEqual([])
  })

  it("skips disabled workflows", async () => {
    await create({ enabled: false })
    await scheduled()
    expect(polls).toBe(0)
  })

  it("keeps going when a poll fails", async () => {
    const broken = await create({ graph: graph("hook.broken") })
    const working = await create({ baselinePending: false })
    pending = [event("a")]
    await scheduled()
    expect(posted).toEqual(["a"])
    expect(await stored(broken.id)).toEqual([])
    expect(await stored(working.id)).toEqual(["a"])
  })

  it("fails runs stuck in running", async () => {
    const workflow = await create()
    const [old, recent] = await db
      .insert(runs)
      .values([
        {
          workflowId: workflow.id,
          startedAt: new Date(Date.now() - 10 * 60_000)
        },
        { workflowId: workflow.id }
      ])
      .returning({ id: runs.id })
    await failStaleRuns(5 * 60_000)
    expect(await runById(old?.id)).toMatchObject({
      status: "failed",
      failure: { message: "The run did not finish in time" }
    })
    expect((await runById(recent?.id))?.status).toBe("running")
  })

  it("reports its health", async () => {
    expect(isSchedulerHealthy()).toBe(false)
    const stop = startScheduler({ registry, intervalMs: 60_000 })
    expect(isSchedulerHealthy()).toBe(true)
    await stop()
    expect(isSchedulerHealthy()).toBe(false)
  })

  it("runs a timer workflow when its slot changes", async () => {
    setSystemTime(new Date("2026-12-16T10:00:30Z"))
    const workflow = await create({
      graph: {
        ...graph("timer.every_n_minutes", { minutes: 1 }),
        steps: [
          {
            id: "post",
            type: "hook.post",
            params: { text: "{{ trigger.time }}" }
          }
        ]
      }
    })
    await scheduled()
    await scheduled()
    setSystemTime(new Date("2026-12-16T10:01:05Z"))
    await scheduled()
    expect(posted).toEqual(["2026-12-16T10:01:00.000Z"])
    expect(await runCount(workflow.id)).toBe(1)
  })
})

describe("timer", () => {
  it("finds the last slot", () => {
    expect(lastSlot(15, Date.parse("2026-12-16T10:44:59Z")).toISOString()).toBe(
      "2026-12-16T10:30:00.000Z"
    )
  })

  it("finds the last daily occurrence", () => {
    const now = new Date(2026, 11, 16, 8, 0)
    expect(lastDailyOccurrence("09:30", now)).toEqual(
      new Date(2026, 11, 15, 9, 30)
    )
    expect(lastDailyOccurrence("07:15", now)).toEqual(
      new Date(2026, 11, 16, 7, 15)
    )
  })

  it("publishes the date of the last daily occurrence", async () => {
    setSystemTime(new Date(2026, 11, 16, 8, 0))
    const daily = timer.actions.find(({ id }) => id === "timer.daily")
    expect(
      await daily?.poll(
        { time: "07:15" },
        { userId, signal: new AbortController().signal }
      )
    ).toEqual([{ id: "2026-12-16 07:15", outputs: { date: "2026-12-16" } }])
  })
})
