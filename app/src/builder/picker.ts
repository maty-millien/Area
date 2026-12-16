import type { ListGroup } from "../lib/listbox"
import { type Catalog, type CatalogLabels, findType } from "./catalog"
import { formatReference } from "./references"
import type { ScopeEntry } from "./scope"

// The key picker's groups: one per earlier step that publishes something,
// each option inserting {{ node.key }}. A step whose type isn't in the
// catalog is left out, since what it publishes is unknown.
export const pickerGroups = (
  scope: readonly ScopeEntry[],
  catalog: Catalog,
  labels: CatalogLabels,
  title: (entry: ScopeEntry) => string
): ListGroup[] =>
  scope.flatMap(entry => {
    const found = findType(catalog, entry.kind, entry.type)
    if (!found || !entry.keys || entry.keys.length === 0) return []
    return [
      {
        label: title(entry),
        icon: found.service.id,
        options: entry.keys.map(key => ({
          value: formatReference(entry.nodeId, key),
          label: labels.key(found.type, key)
        }))
      }
    ]
  })

// The choices of a node type: one group per service that has some.
export const typeGroups = (
  catalog: Catalog,
  kind: "action" | "reaction",
  labels: CatalogLabels
): ListGroup[] =>
  catalog.services.flatMap(service => {
    const types = kind === "action" ? service.actions : service.reactions
    if (types.length === 0) return []
    return [
      {
        label: labels.service(service),
        options: types.map(type => ({
          value: type.id,
          label: labels.type(type),
          detail: labels.description(type),
          icon: service.id
        }))
      }
    ]
  })
