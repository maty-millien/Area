import { type Static, t } from "elysia"

const Status = t.Union([
  t.Literal("running"),
  t.Literal("succeeded"),
  t.Literal("failed"),
])

const Step = t.Object({
  nodeId: t.String({ description: "A node id, or condition" }),
  status: t.Union([t.Literal("succeeded"), t.Literal("failed")]),
  startedAt: t.String({ format: "date-time" }),
  finishedAt: t.String({ format: "date-time" }),
  branch: t.Optional(
    t.Union([t.Literal("true"), t.Literal("false")], {
      description: "Branch taken, for the condition",
    }),
  ),
  error: t.Optional(t.String()),
})

const Failure = t.Object({
  nodeId: t.Nullable(
    t.String({ description: "Null when the server stopped during the run" }),
  ),
  missingKey: t.Nullable(
    t.String({ description: "Referenced key absent at runtime, as node.key" }),
  ),
  message: t.String(),
})

export const Run = t.Object({
  id: t.String(),
  workflowId: t.String(),
  status: Status,
  startedAt: t.String({ format: "date-time" }),
  finishedAt: t.Nullable(t.String({ format: "date-time" })),
  failure: t.Nullable(Failure),
  steps: t.Array(Step, { description: "Nodes run, in order" }),
})

export type RunStatus = Static<typeof Status>
export type Step = Static<typeof Step>
export type Failure = Static<typeof Failure>
