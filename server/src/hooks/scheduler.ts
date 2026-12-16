import { and, eq, lt, sql } from "drizzle-orm"

import { db } from "../db/client"
import { events, runs, workflows } from "../db/schema"
import { runWorkflow } from "../runs/engine"
import type { TriggerEvent } from "../services/define"
import {
  registry as defaultRegistry,
  type Registry
} from "../services/registry"
import type { Graph } from "../workflows/schemas"

type Options = {
  registry?: Registry
  intervalMs?: number
  pollTimeoutMs?: number
  staleAfterMs?: number
}

type ScheduledWorkflow = {
  id: string
  userId: string
  graph: Graph
  baselinePending: boolean
}

const inFlight = new Map<string, Promise<void>>()
const lastErrors = new Map<string, string>()
let healthWindowMs = 0
let lastTickAt = 0

export const isSchedulerHealthy = () =>
  healthWindowMs > 0 && Date.now() - lastTickAt <= healthWindowMs

export const failStaleRuns = (staleAfterMs: number) =>
  db
    .update(runs)
    .set({
      status: "failed",
      finishedAt: new Date(),
      failure: {
        nodeId: null,
        missingKey: null,
        message: "The run did not finish in time"
      }
    })
    .where(
      and(
        eq(runs.status, "running"),
        lt(runs.startedAt, new Date(Date.now() - staleAfterMs))
      )
    )

const poll = async (
  workflow: ScheduledWorkflow,
  registry: Registry,
  timeoutMs: number
) => {
  const type = registry.actions.get(workflow.graph.trigger.type)
  if (!type) throw new Error(`Unknown Action "${workflow.graph.trigger.type}"`)
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error(`No answer after ${timeoutMs / 1000} s`))
    }, timeoutMs)
  })
  try {
    return await Promise.race([
      type.poll(workflow.graph.trigger.params, {
        userId: workflow.userId,
        signal: controller.signal
      }),
      timeout
    ])
  } finally {
    clearTimeout(timer)
  }
}

const recordBaseline = async (
  workflow: ScheduledWorkflow,
  found: TriggerEvent[]
) => {
  await db.transaction(async tx => {
    await tx.delete(events).where(eq(events.workflowId, workflow.id))
    if (found.length > 0)
      await tx
        .insert(events)
        .values(
          found.map(({ id }) => ({ workflowId: workflow.id, eventId: id }))
        )
        .onConflictDoNothing()
    await tx
      .update(workflows)
      .set({ baselinePending: false })
      .where(
        and(
          eq(workflows.id, workflow.id),
          sql`${workflows.graph} -> 'trigger' = ${JSON.stringify(workflow.graph.trigger)}::jsonb`
        )
      )
  })
}

const recordNew = async (
  workflow: ScheduledWorkflow,
  found: TriggerEvent[]
) => {
  const ids = found.map(({ id }) => id)
  if (ids.length === 0) return []
  const inserted = await db
    .insert(events)
    .values(ids.map(eventId => ({ workflowId: workflow.id, eventId })))
    .onConflictDoNothing()
    .returning({ eventId: events.eventId })
  const fresh = new Set(inserted.map(({ eventId }) => eventId))
  return found.filter(({ id }) => fresh.delete(id))
}

const handle = async (
  workflow: ScheduledWorkflow,
  registry: Registry,
  pollTimeoutMs: number
) => {
  const found = await poll(workflow, registry, pollTimeoutMs)
  if (workflow.baselinePending) {
    await recordBaseline(workflow, found)
    return
  }
  const fresh = await recordNew(workflow, found)
  await fresh.reduce(async (previous, event) => {
    await previous
    await runWorkflow(workflow, event.outputs, registry)
  }, Promise.resolve())
}

const report = (workflowId: string, error: unknown) => {
  const message = error instanceof Error ? error.message : String(error)
  if (lastErrors.get(workflowId) === message) return
  lastErrors.set(workflowId, message)
  console.error(`Workflow ${workflowId}: ${message}`)
}

export const tick = async ({
  registry = defaultRegistry,
  pollTimeoutMs = 30_000,
  staleAfterMs = 5 * 60_000
}: Options = {}) => {
  await failStaleRuns(staleAfterMs)
  const enabled = await db
    .select({
      id: workflows.id,
      userId: workflows.userId,
      graph: workflows.graph,
      baselinePending: workflows.baselinePending
    })
    .from(workflows)
    .where(eq(workflows.enabled, true))
  lastTickAt = Date.now()
  const ids = new Set(enabled.map(({ id }) => id))
  for (const id of lastErrors.keys()) if (!ids.has(id)) lastErrors.delete(id)
  const started = enabled
    .filter(({ id }) => !inFlight.has(id))
    .map(workflow => {
      const job = handle(workflow, registry, pollTimeoutMs)
        .then(() => {
          lastErrors.delete(workflow.id)
        })
        .catch((error: unknown) => report(workflow.id, error))
        .finally(() => inFlight.delete(workflow.id))
      inFlight.set(workflow.id, job)
      return job
    })
  await Promise.all(started)
}

export const startScheduler = ({
  intervalMs = 10_000,
  ...options
}: Options = {}) => {
  healthWindowMs = Math.max(3 * intervalMs, 30_000)
  lastTickAt = Date.now()
  const active = new Set<Promise<void>>()
  const run = () => {
    const pending = tick(options).catch((error: unknown) =>
      console.error(
        `Scheduler: ${error instanceof Error ? error.message : String(error)}`
      )
    )
    active.add(pending)
    void pending.finally(() => active.delete(pending))
  }
  run()
  const interval = setInterval(run, intervalMs)
  return async () => {
    clearInterval(interval)
    healthWindowMs = 0
    await Promise.all(active)
  }
}
