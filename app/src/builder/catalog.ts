import { useTranslation } from "react-i18next"

import type { About, NodeType, Service } from "../api/types"

// Everything the builder offers comes from GET /about.json: nothing about a
// service is written in the client. Names and descriptions are translated
// when a translation exists under catalog.<node id>, and fall back to the
// server's English text otherwise, so a new Action works without any client
// change and only reads in English until someone translates it.

export type CatalogEntry = { service: Service; type: NodeType }

export type Catalog = {
  services: readonly Service[]
  actions: ReadonlyMap<string, CatalogEntry>
  reactions: ReadonlyMap<string, CatalogEntry>
}

export type NodeKind = "action" | "reaction"

export const toCatalog = (about: About): Catalog => {
  const { services } = about.server
  const entries = (pick: (service: Service) => NodeType[]) =>
    new Map(
      services.flatMap(service =>
        pick(service).map(type => [type.id, { service, type }] as const)
      )
    )
  return {
    services,
    actions: entries(service => service.actions),
    reactions: entries(service => service.reactions)
  }
}

export const findType = (catalog: Catalog, kind: NodeKind, id: string) =>
  (kind === "action" ? catalog.actions : catalog.reactions).get(id)

export const publishedKeys = (
  catalog: Catalog,
  kind: NodeKind,
  id: string
): readonly string[] | null =>
  findType(catalog, kind, id)?.type.publishes ?? null

type Translate = (key: string) => string | undefined

// "channelId" and "run_url" become "Channel id" and "Run url".
export const humanize = (name: string) => {
  const words = name
    .replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll("_", " ")
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const catalogLabels = (translate: Translate) => ({
  service: (service: Service) =>
    translate(`catalog.${service.id}.name`) ?? service.name,
  type: (type: NodeType) => translate(`catalog.${type.id}.name`) ?? type.name,
  description: (type: NodeType) =>
    translate(`catalog.${type.id}.description`) ?? type.description,
  param: (type: NodeType, name: string) =>
    translate(`catalog.${type.id}.params.${name}`) ?? humanize(name),
  key: (type: NodeType, key: string) =>
    translate(`catalog.${type.id}.keys.${key}`) ?? humanize(key),
  // Help under a field, like the expected format. None when untranslated:
  // the schema has no text to fall back to.
  hint: (type: NodeType, name: string) =>
    translate(`catalog.${type.id}.hints.${name}`)
})

export type CatalogLabels = ReturnType<typeof catalogLabels>

export const useCatalogLabels = () => {
  const { i18n } = useTranslation()
  return catalogLabels(key => {
    for (const language of [i18n.language, "en"]) {
      const value: unknown = i18n.getResource(language, "translation", key)
      if (typeof value === "string") return value
    }
  })
}
