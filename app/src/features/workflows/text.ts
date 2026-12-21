import { findReferences } from "@shared/references"
import { useTranslation } from "react-i18next"

import type { Graph, Reaction } from "@/src/api/types"
import {
  type Catalog,
  type CatalogEntry,
  findType,
  humanize
} from "@/src/features/builder/catalog"
import { fieldsOf } from "@/src/features/builder/schema-form"
import { useBuilderText } from "@/src/features/builder/text"
import { formatDateTime } from "@/src/lib/format"
import { serviceOf } from "@/src/lib/services"

export type Segment =
  | { kind: "text"; text: string }
  | { kind: "value"; label: string; service: string; key: string }

type ParamLine = { name: string; label: string; segments: Segment[] }

type FlowItem =
  | { kind: "service"; service: string; key: string }
  | { kind: "branch"; key: string }

const emptyCatalog: Catalog = {
  services: [],
  actions: new Map(),
  reactions: new Map()
}

const isoPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

const reactionsOf = (graph: Graph): Reaction[] => [
  ...graph.steps,
  ...(graph.condition?.ifTrue ?? []),
  ...(graph.condition?.ifFalse ?? [])
]

const serviceOfNode = (graph: Graph, nodeId: string) => {
  if (nodeId === "trigger") return serviceOf(graph.trigger.type)
  const node = reactionsOf(graph).find(candidate => candidate.id === nodeId)
  return node ? serviceOf(node.type) : ""
}

export const flowOf = (graph: Graph): FlowItem[] => {
  const items: FlowItem[] = []
  const push = (type: string) => {
    const service = serviceOf(type)
    const last = items.at(-1)
    if (last?.kind !== "service" || last.service !== service)
      items.push({
        kind: "service",
        service,
        key: `${service}-${items.length}`
      })
  }
  push(graph.trigger.type)
  graph.steps.forEach(step => push(step.type))
  const { condition } = graph
  if (condition) {
    items.push({ kind: "branch", key: "branch" })
    for (const step of [...condition.ifTrue, ...condition.ifFalse])
      push(step.type)
  }
  return items
}

const numberParam = (params: Record<string, unknown>, name: string) => {
  const value = params[name]
  return typeof value === "number" ? value : Number(value)
}

const textParam = (params: Record<string, unknown>, name: string) => {
  const value = params[name]
  if (typeof value === "string") return value
  return typeof value === "number" ? String(value) : ""
}

export const useWorkflowText = (catalog: Catalog | null) => {
  const { t, i18n } = useTranslation()
  const source = catalog ?? emptyCatalog
  const text = useBuilderText(source)
  const locale = i18n.language

  const triggerSummary = ({ type, params }: Graph["trigger"]) => {
    switch (type) {
      case "timer.every_n_minutes":
        return t("workflows.triggers.everyMinutes", {
          count: numberParam(params, "minutes")
        })
      case "timer.daily":
        return t("workflows.triggers.daily", {
          time: textParam(params, "time")
        })
      case "github.workflow_run_failed":
        return t("workflows.triggers.githubFailed", {
          repository: textParam(params, "repository")
        })
      case "gmail.new_mail":
        return t("workflows.triggers.newMail", {
          query: textParam(params, "query")
        })
      case "gcalendar.event_starts_soon":
        return t("workflows.triggers.calendarSoon", {
          minutes: numberParam(params, "minutes")
        })
      case "ical.event_starts_soon":
        return t("workflows.triggers.feedSoon", {
          minutes: numberParam(params, "minutes")
        })
      case "ical.new_event":
        return t("workflows.triggers.feedNew")
      case "discord.new_message":
        return t("workflows.triggers.discordMessage")
      case "weather.rain_tomorrow":
        return t("workflows.triggers.rainTomorrow")
      case "weather.cold_tomorrow":
        return t("workflows.triggers.coldTomorrow", {
          degrees: numberParam(params, "belowCelsius")
        })
      default:
        return catalog ? typeLabel("action", type) : null
    }
  }

  const typeLabel = (kind: "action" | "reaction", type: string) =>
    findType(source, kind, type)
      ? text.typeLabel(kind, type)
      : t("workflows.unknownType")

  const entryOfNode = (graph: Graph, nodeId: string) => {
    if (nodeId === "trigger")
      return findType(source, "action", graph.trigger.type)
    const node = reactionsOf(graph).find(candidate => candidate.id === nodeId)
    return node ? findType(source, "reaction", node.type) : undefined
  }

  const segmentsOf = (graph: Graph, value: string): Segment[] => {
    const segments: Segment[] = []
    let rest = value
    for (const reference of findReferences(value)) {
      const at = rest.indexOf(reference.raw)
      const key = String(value.length - rest.length + at)
      if (at > 0) segments.push({ kind: "text", text: rest.slice(0, at) })
      rest = rest.slice(at + reference.raw.length)
      if (reference.node === null) {
        segments.push({ kind: "text", text: reference.raw })
        continue
      }
      const entry: CatalogEntry | undefined = entryOfNode(graph, reference.node)
      segments.push({
        kind: "value",
        key,
        label: entry
          ? text.labels.key(entry.type, reference.key)
          : humanize(reference.key),
        service: serviceOfNode(graph, reference.node)
      })
    }
    if (rest) segments.push({ kind: "text", text: rest })
    return segments
  }

  const displayValue = (value: unknown) => {
    if (typeof value === "number")
      return new Intl.NumberFormat(locale, {
        maximumFractionDigits: 6
      }).format(value)
    if (typeof value === "string" && isoPattern.test(value)) {
      const date = new Date(value)
      return Number.isNaN(date.getTime())
        ? value
        : formatDateTime(value, locale)
    }
    if (typeof value === "string") return value
    return value === undefined || value === null ? "" : JSON.stringify(value)
  }

  const paramLines = (
    graph: Graph,
    kind: "action" | "reaction",
    node: { type: string; params: Record<string, unknown> }
  ): ParamLine[] => {
    const entry = findType(source, kind, node.type)
    const ordered = entry
      ? fieldsOf(entry.type.parameters).map(field => field.name)
      : []
    const names = [
      ...ordered,
      ...Object.keys(node.params).filter(name => !ordered.includes(name))
    ].filter(
      name => node.params[name] !== undefined && node.params[name] !== ""
    )
    return names.map(name => {
      const raw = node.params[name]
      return {
        name,
        label: entry ? text.labels.param(entry.type, name) : humanize(name),
        segments:
          typeof raw === "string" && !isoPattern.test(raw)
            ? segmentsOf(graph, raw)
            : [{ kind: "text", text: displayValue(raw) }]
      }
    })
  }

  const serviceLabel = (kind: "action" | "reaction", type: string) => {
    const entry = findType(source, kind, type)
    return entry ? text.labels.service(entry.service) : null
  }

  return { triggerSummary, typeLabel, serviceLabel, segmentsOf, paramLines }
}

export type WorkflowText = ReturnType<typeof useWorkflowText>
