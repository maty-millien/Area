import { db } from "@server/src/db/client"
import { runs } from "@server/src/db/schema"
import type { Failure, RunStatus, Step } from "@server/src/runs/schemas"
import type { Outputs, ReactionType } from "@server/src/services/define"
import {
  type Registry,
  registry as defaultRegistry
} from "@server/src/services/registry"
import { MissingKey, substitute } from "@server/src/workflows/references"
import type { Graph, ReactionNode } from "@server/src/workflows/schemas"
import { Value } from "@sinclair/typebox/value"
import { eq } from "drizzle-orm"

type Execution = {
  status: Exclude<RunStatus, "running">
  steps: Step[]
  failure: Failure | null
}

type Options = {
  registry: Registry
  userId: string
  timeoutMs?: number
  onStep?: (steps: Step[]) => PromiseLike<unknown>
}

class RunFailed extends Error {
  constructor(readonly failure: Failure) {
    super(failure.message)
  }
}

export class TimedOut extends Error {}

export const withTimeout = async <T>(
  start: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number
) => {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new TimedOut(`No answer after ${timeoutMs / 1000} s`))
    }, timeoutMs)
  })
  try {
    return await Promise.race([start(controller.signal), timeout])
  } finally {
    clearTimeout(timer)
  }
}

const resolveParams = (
  type: ReactionType,
  params: Record<string, unknown>,
  scope: Map<string, Outputs>
) => {
  const resolved = Object.fromEntries(
    Object.entries(params).map(([field, value]) => [
      field,
      typeof value === "string" ? substitute(value, scope) : value
    ])
  )
  const [error] = Value.Errors(type.parameters, resolved)
  if (error)
    throw new Error(
      `Invalid parameter ${error.path.slice(1) || "list"}: ${error.message}`
    )
  return resolved
}

export const execute = async (
  graph: Graph,
  triggerOutputs: Outputs,
  { registry, userId, timeoutMs = 30_000, onStep }: Options
): Promise<Execution> => {
  const scope = new Map([["trigger", triggerOutputs]])
  const steps: Step[] = []

  const step = async (
    nodeId: string,
    work: () => Pick<Step, "branch"> | Promise<Pick<Step, "branch">>
  ) => {
    const startedAt = new Date().toISOString()
    let extra: Pick<Step, "branch"> = {}
    let failure: Failure | null = null
    try {
      extra = await work()
    } catch (error) {
      failure = {
        nodeId,
        missingKey: error instanceof MissingKey ? error.key : null,
        message: error instanceof Error ? error.message : String(error)
      }
    }
    const finishedAt = new Date().toISOString()
    steps.push(
      failure
        ? {
            nodeId,
            status: "failed",
            startedAt,
            finishedAt,
            error: failure.message
          }
        : { nodeId, status: "succeeded", startedAt, finishedAt, ...extra }
    )
    await onStep?.(steps)
    if (failure) throw new RunFailed(failure)
  }

  const runReactions = (nodes: ReactionNode[]) =>
    nodes.reduce(
      (previous, node) =>
        previous.then(() =>
          step(node.id, async () => {
            const type = registry.reactions.get(node.type)
            if (!type) throw new Error(`Unknown REAction "${node.type}"`)
            const params = resolveParams(type, node.params, scope)
            const outputs = await withTimeout(
              signal => type.run(params, { userId, signal }),
              timeoutMs
            )
            scope.set(node.id, outputs)
            return {}
          })
        ),
      Promise.resolve()
    )

  try {
    await runReactions(graph.steps)
    const { condition } = graph
    if (condition) {
      let matches = false
      await step("condition", () => {
        const left = substitute(condition.left, scope)
        matches =
          condition.operator === "equals"
            ? left === condition.right
            : left.includes(condition.right)
        return { branch: matches ? "true" : "false" }
      })
      await runReactions(matches ? condition.ifTrue : condition.ifFalse)
    }
    return { status: "succeeded", steps, failure: null }
  } catch (error) {
    const failure =
      error instanceof RunFailed
        ? error.failure
        : {
            nodeId: null,
            missingKey: null,
            message: error instanceof Error ? error.message : String(error)
          }
    return { status: "failed", steps, failure }
  }
}

export const runWorkflow = async (
  workflow: { id: string; userId: string; graph: Graph },
  triggerOutputs: Outputs,
  registry = defaultRegistry
) => {
  const [run] = await db
    .insert(runs)
    .values({ workflowId: workflow.id })
    .returning({ id: runs.id })
  if (!run) throw new Error("The run was not recorded")
  const execution = await execute(workflow.graph, triggerOutputs, {
    registry,
    userId: workflow.userId,
    onStep: steps => db.update(runs).set({ steps }).where(eq(runs.id, run.id))
  })
  await db
    .update(runs)
    .set({ ...execution, finishedAt: new Date() })
    .where(eq(runs.id, run.id))
  return { id: run.id, ...execution }
}

export const failInterruptedRuns = () =>
  db
    .update(runs)
    .set({
      status: "failed",
      finishedAt: new Date(),
      failure: {
        nodeId: null,
        missingKey: null,
        message: "The server stopped during the run"
      }
    })
    .where(eq(runs.status, "running"))
