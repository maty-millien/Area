import { type Catalog, type NodeKind, publishedKeys } from "./catalog"
import { type Draft, type DraftNode, listOf, locate } from "./graph"

// Which earlier values a field may reference, following the order the engine
// runs nodes in: the trigger, the steps, then one branch of the condition.
// The key picker offers exactly these, and check.ts refuses anything else,
// as the server does on save.

export type Target =
  | { kind: "trigger" }
  | { kind: "condition" }
  | { kind: "node"; id: string }

export type ScopeEntry = {
  nodeId: string
  kind: NodeKind
  type: string
  // null when the type isn't in the catalog: its keys can't be checked.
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

// Returns null for a node that isn't in the draft.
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
