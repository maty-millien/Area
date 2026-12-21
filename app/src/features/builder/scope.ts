import { type Publishes, scopeAt, type ScopeEntry } from "@shared/graph"

import { type Catalog, publishedKeys } from "@/src/features/builder/catalog"
import { type Draft, locate } from "@/src/features/builder/graph"

export type Target =
  { kind: "trigger" } | { kind: "condition" } | { kind: "node"; id: string }

const publishesIn =
  (catalog: Catalog): Publishes =>
  (kind, type) =>
    publishedKeys(catalog, kind, type)

export const scopeOf = (
  draft: Draft,
  catalog: Catalog,
  target: Target
): ScopeEntry[] | null => {
  if (target.kind !== "node")
    return scopeAt(draft, publishesIn(catalog), target)
  const place = locate(draft, target.id)
  return place
    ? scopeAt(draft, publishesIn(catalog), { kind: "node", place })
    : null
}
