import { type Static, t } from "elysia"

const NodeId = t.String({
  description:
    "Unique in the workflow and used in references: a lowercase letter, then up to 63 lowercase letters, digits or _"
})

const Params = t.Record(t.String(), t.Unknown(), {
  description: "Values for the node type's parameters from about.json"
})

const strict = { additionalProperties: false }

const Trigger = t.Object(
  {
    id: t.String({ description: "Always trigger" }),
    type: t.String({ description: "Action id from about.json" }),
    params: Params
  },
  strict
)

const Reaction = t.Object(
  {
    id: NodeId,
    type: t.String({ description: "REAction id from about.json" }),
    params: Params
  },
  strict
)

const Condition = t.Object(
  {
    left: t.String({
      description:
        "Text with at least one reference, such as {{ trigger.branch }}"
    }),
    operator: t.Union([t.Literal("equals"), t.Literal("contains")]),
    right: t.String(),
    ifTrue: t.Array(Reaction, {
      description: "Runs when the comparison is true"
    }),
    ifFalse: t.Array(Reaction, {
      description: "Runs when the comparison is false"
    })
  },
  strict
)

export const Graph = t.Object(
  {
    trigger: Trigger,
    steps: t.Array(Reaction, {
      description: "Runs in order after the trigger"
    }),
    condition: t.Optional(Condition)
  },
  strict
)

export const WorkflowInput = t.Object({
  name: t.String({ minLength: 1 }),
  graph: Graph
})

const LastRun = t.Nullable(
  t.Object({
    status: t.Union([
      t.Literal("running"),
      t.Literal("succeeded"),
      t.Literal("failed")
    ]),
    startedAt: t.String({ format: "date-time" }),
    finishedAt: t.Nullable(t.String({ format: "date-time" }))
  }),
  { description: "The newest run, or null when the workflow never ran" }
)

export const Workflow = t.Object({
  id: t.String(),
  name: t.String(),
  enabled: t.Boolean(),
  graph: Graph,
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
  lastRun: LastRun
})

export const InvalidWorkflow = t.Object({
  message: t.String(),
  errors: t.Array(
    t.Object({
      nodeId: t.String({ description: "trigger, condition or a node id" }),
      field: t.Nullable(
        t.String({ description: "Parameter name, or left for a condition" })
      ),
      message: t.String()
    })
  )
})

export type Graph = Static<typeof Graph>
export type ReactionNode = Static<typeof Reaction>
export type Workflow = Static<typeof Workflow>
export type ValidationError = Static<typeof InvalidWorkflow>["errors"][number]
