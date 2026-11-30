import { type Static, t } from "elysia";

const ActionNode = t.Object({
  id: t.String(),
  kind: t.Literal("action"),
  type: t.String({ description: "Action id from about.json" }),
  params: t.Record(t.String(), t.Unknown()),
});

const ReactionNode = t.Object({
  id: t.String(),
  kind: t.Literal("reaction"),
  type: t.String({ description: "REAction id from about.json" }),
  params: t.Record(t.String(), t.Unknown()),
});

const ConditionNode = t.Object({
  id: t.String(),
  kind: t.Literal("condition"),
  left: t.String({ description: "A reference such as {{ trigger.branch }}" }),
  operator: t.Union([t.Literal("equals"), t.Literal("contains")]),
  right: t.String(),
});

export const Node = t.Union([ActionNode, ReactionNode, ConditionNode]);

export const Edge = t.Object({
  from: t.String(),
  to: t.String(),
  branch: t.Optional(t.Union([t.Literal("true"), t.Literal("false")])),
});

export const WorkflowInput = t.Object({
  name: t.String({ minLength: 1 }),
  nodes: t.Array(Node),
  edges: t.Array(Edge),
});

export const Workflow = t.Object({
  id: t.String(),
  name: t.String(),
  enabled: t.Boolean(),
  nodes: t.Array(Node),
  edges: t.Array(Edge),
  createdAt: t.String({ format: "date-time" }),
  updatedAt: t.String({ format: "date-time" }),
});

export type Workflow = Static<typeof Workflow>;
