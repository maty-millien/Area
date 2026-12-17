import {
  type Catalog,
  type CatalogLabels,
  findType
} from "@/src/features/builder/catalog"
import type { ListGroup } from "@/src/features/builder/listbox-model"
import { formatReference } from "@/src/features/builder/references"
import type { ScopeEntry } from "@/src/features/builder/scope"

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
