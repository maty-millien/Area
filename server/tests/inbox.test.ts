import { expect, it } from "bun:test"

import { eq } from "drizzle-orm"

import { db } from "../src/db/client"
import { inbox, user, workflows } from "../src/db/schema"
import { runWorkflow } from "../src/runs/engine"
import { api, ok, request, signIn, workflowInput } from "./request"

it("delivers a task and its receipt only to the workflow owner", async () => {
  const other = await signIn("inbox-other@example.com")
  const workflow = ok(
    await api.workflows.post({
      name: "Break",
      graph: {
        trigger: workflowInput().graph.trigger,
        steps: [],
        condition: {
          left: "{{ trigger.time }}",
          operator: "equals",
          right: "10:00",
          ifTrue: [
            {
              id: "task",
              type: "inbox.create_task",
              params: { message: "Take a break" }
            },
            {
              id: "receipt",
              type: "inbox.notify",
              params: { message: "Created {{ task.id }}" }
            }
          ],
          ifFalse: []
        }
      }
    })
  )
  try {
    const [row] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, workflow.id))
    if (!row) throw new Error("Missing workflow")
    await runWorkflow(row, { time: "09:59" })
    expect(ok(await api.inbox.get())).toEqual([])
    const run = await runWorkflow(row, { time: "10:00" })
    expect(run.status).toBe("succeeded")
    const items = ok(await api.inbox.get())
    const task = items.find(item => item.task)
    if (!task) throw new Error("No task")
    expect(items.find(item => !item.task)?.message).toBe(`Created ${task.id}`)
    expect(
      await (await request("GET", "/api/inbox", undefined, other)).json()
    ).toEqual([])
    await request("DELETE", `/api/inbox/${task.id}`, undefined, other)
    expect(ok(await api.inbox.get())).toHaveLength(2)
    await Promise.all(items.map(item => api.inbox({ id: item.id }).delete()))
    expect(ok(await api.inbox.get())).toEqual([])
  } finally {
    await api.workflows({ id: workflow.id }).delete()
  }
})

it("dismisses every notification but keeps tasks", async () => {
  const other = await signIn("inbox-bulk-other@example.com")
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, "test@example.com"))
  const [stranger] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, "inbox-bulk-other@example.com"))
  if (!owner || !stranger) throw new Error("Missing users")
  await db.insert(inbox).values([
    { userId: owner.id, message: "Read me", task: false },
    { userId: owner.id, message: "Do me", task: true },
    { userId: stranger.id, message: "Not yours", task: false }
  ])
  try {
    const response = await request("DELETE", "/api/inbox")
    expect(response.status).toBe(204)
    expect(
      ok(await api.inbox.get()).map(({ message, task }) => ({ message, task }))
    ).toEqual([{ message: "Do me", task: true }])
    expect(
      await (await request("GET", "/api/inbox", undefined, other)).json()
    ).toMatchObject([{ message: "Not yours" }])
  } finally {
    await db.delete(inbox).where(eq(inbox.userId, owner.id))
    await db.delete(inbox).where(eq(inbox.userId, stranger.id))
  }
})
