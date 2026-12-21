import type { ListName } from "@shared/graph"

import { type Draft, listOf, locate } from "@/src/features/builder/graph"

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

export const neighbourAfterRemoval = (
  draft: Draft,
  nodeId: string
): string | null => {
  const place = locate(draft, nodeId)
  const list = place ? listOf(draft, place.list) : null
  if (!place || !list) return null
  return (list[place.index + 1] ?? list[place.index - 1])?.id ?? null
}

export const branchSize = (draft: Draft) =>
  (draft.condition?.ifTrue.length ?? 0) + (draft.condition?.ifFalse.length ?? 0)
