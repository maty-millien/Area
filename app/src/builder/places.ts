import { type Draft, type ListName, listOf, locate } from "./graph"

// Where a node sits, as the builder names it: "Step 2", or "If true, step 1".
// Numbers follow the list, so they change when steps move, while the node id
// used in references stays the same.
export type NodePlace =
  | { kind: "trigger" }
  | { kind: "condition" }
  | { kind: "step"; list: ListName; number: number; total: number }

export const placeOf = (draft: Draft, nodeId: string): NodePlace | null => {
  if (nodeId === "trigger") return { kind: "trigger" }
  if (nodeId === "condition")
    return draft.condition ? { kind: "condition" } : null
  const place = locate(draft, nodeId)
  if (!place) return null
  return {
    kind: "step",
    list: place.list,
    number: place.index + 1,
    total: listOf(draft, place.list)?.length ?? 0
  }
}

// The node to focus once one is removed: the one now at its place, else the
// one before it, else none, and the caller focuses the list's add button.
export const neighbourAfterRemoval = (
  draft: Draft,
  nodeId: string
): string | null => {
  const place = locate(draft, nodeId)
  const list = place ? listOf(draft, place.list) : null
  if (!place || !list) return null
  return (list[place.index + 1] ?? list[place.index - 1])?.id ?? null
}

// How many steps removing the condition takes with it.
export const branchSize = (draft: Draft) =>
  (draft.condition?.ifTrue.length ?? 0) + (draft.condition?.ifFalse.length ?? 0)
