import { findReferences, hasReference } from "./references"

export type NodeKind = "action" | "reaction"

type Keys = readonly string[] | null

export type Publishes = (kind: NodeKind, type: string) => Keys

export type ListName = "steps" | "ifTrue" | "ifFalse"

export type Place = { list: ListName; index: number }

type Target =
  { kind: "trigger" } | { kind: "condition" } | { kind: "node"; place: Place }

type GraphNode = { id: string; type: string }

type GraphShape<Node extends GraphNode = GraphNode> = {
  trigger: { type: string }
  steps: readonly Node[]
  condition?: {
    ifTrue: readonly Node[]
    ifFalse: readonly Node[]
  } | null
}

export type ScopeEntry = {
  nodeId: string
  kind: NodeKind
  type: string
  keys: Keys
}

export type GraphProblem =
  | { code: "malformedReference"; reference: string }
  | { code: "unknownNode" | "notBefore"; reference: string; node: string }
  | {
      code: "unknownKey" | "noKeys"
      reference: string
      node: string
      keys: readonly string[]
    }
  | { code: "leftNeedsReference" | "rightHasReference" }

export const nodesIn = <Node extends GraphNode>(
  graph: GraphShape<Node>,
  list: ListName
): readonly Node[] =>
  list === "steps" ? graph.steps : (graph.condition?.[list] ?? [])

export const reactionsOf = <Node extends GraphNode>(
  graph: GraphShape<Node>
): Node[] => [
  ...graph.steps,
  ...(graph.condition?.ifTrue ?? []),
  ...(graph.condition?.ifFalse ?? [])
]

export const nodeIdsOf = (graph: GraphShape): ReadonlySet<string> =>
  new Set(["trigger", ...reactionsOf(graph).map(node => node.id)])

export const scopeAt = (
  graph: GraphShape,
  publishes: Publishes,
  target: Target
): ScopeEntry[] => {
  if (target.kind === "trigger") return []
  const entry = (kind: NodeKind, nodeId: string, type: string) => ({
    nodeId,
    kind,
    type,
    keys: publishes(kind, type)
  })
  const reactions = (nodes: readonly GraphNode[]) =>
    nodes.map(node => entry("reaction", node.id, node.type))
  const trigger = entry("action", "trigger", graph.trigger.type)
  if (target.kind === "condition") return [trigger, ...reactions(graph.steps)]
  const { list, index } = target.place
  const before = reactions(nodesIn(graph, list).slice(0, index))
  return list === "steps"
    ? [trigger, ...before]
    : [trigger, ...reactions(graph.steps), ...before]
}

export const checkReferences = (
  text: string,
  scope: readonly ScopeEntry[],
  nodeIds: ReadonlySet<string>
): GraphProblem[] => {
  const byNode = new Map(scope.map(entry => [entry.nodeId, entry]))
  return findReferences(text).flatMap(({ raw, node, key }): GraphProblem[] => {
    if (!node) return [{ code: "malformedReference", reference: raw }]
    const entry = byNode.get(node)
    if (!entry)
      return [
        {
          code: nodeIds.has(node) ? "notBefore" : "unknownNode",
          reference: raw,
          node
        }
      ]
    if (entry.keys && !entry.keys.includes(key))
      return [
        {
          code: entry.keys.length > 0 ? "unknownKey" : "noKeys",
          reference: raw,
          node,
          keys: entry.keys
        }
      ]
    return []
  })
}

type ConditionProblem = {
  field: "left" | "right"
  problem: GraphProblem
}

export const checkCondition = (
  condition: { left: string; right: string },
  scope: readonly ScopeEntry[],
  nodeIds: ReadonlySet<string>
): ConditionProblem[] => [
  ...(hasReference(condition.left)
    ? []
    : [
        {
          field: "left" as const,
          problem: { code: "leftNeedsReference" as const }
        }
      ]),
  ...checkReferences(condition.left, scope, nodeIds).map(problem => ({
    field: "left" as const,
    problem
  })),
  ...(hasReference(condition.right)
    ? [
        {
          field: "right" as const,
          problem: { code: "rightHasReference" as const }
        }
      ]
    : [])
]
