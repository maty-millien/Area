import {
  type Catalog,
  type NodeKind,
  publishedKeys
} from "@/src/features/builder/catalog"
import {
  type Draft,
  type DraftNode,
  listOf,
  locate
} from "@/src/features/builder/graph"

export type Target =
  | { kind: "trigger" }
  | { kind: "condition" }
  | { kind: "node"; id: string }

export type ScopeEntry = {
  nodeId: string
  kind: NodeKind
  type: string
  keys: readonly string[] | null
}

const entryOf = (
  catalog: Catalog,
  kind: NodeKind,
  nodeId: string,
  type: string
): ScopeEntry => ({
  nodeId,
  kind,
  type,
  keys: publishedKeys(catalog, kind, type)
})

const reactions = (catalog: Catalog, nodes: readonly DraftNode[]) =>
  nodes.map(node => entryOf(catalog, "reaction", node.id, node.type))

export const scopeOf = (
  draft: Draft,
  catalog: Catalog,
  target: Target
): ScopeEntry[] | null => {
  if (target.kind === "trigger") return []
  const trigger = entryOf(catalog, "action", "trigger", draft.trigger.type)
  if (target.kind === "condition")
    return [trigger, ...reactions(catalog, draft.steps)]
  const place = locate(draft, target.id)
  const list = place ? listOf(draft, place.list) : null
  if (!place || !list) return null
  const before = reactions(catalog, list.slice(0, place.index))
  return place.list === "steps"
    ? [trigger, ...before]
    : [trigger, ...reactions(catalog, draft.steps), ...before]
}
