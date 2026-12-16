import { useTranslation } from "react-i18next"

import type { Graph } from "../api/types"
import {
  type Catalog,
  catalogLabels,
  findType,
  humanize,
  type NodeKind,
  type Translate
} from "../builder/catalog"
import { serviceOf } from "../lib/services"

export type RunNode = { id: string; kind: NodeKind; type: string }

const referencePattern = /\{\{\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)\s*\}\}/g

export const connectProvider = (message: string) =>
  /^Connect (.+) first$/.exec(message)?.[1] ?? null

export const graphNodes = (graph: Graph | null): RunNode[] =>
  graph
    ? [
        { id: graph.trigger.id, kind: "action", type: graph.trigger.type },
        ...[
          ...graph.steps,
          ...(graph.condition?.ifTrue ?? []),
          ...(graph.condition?.ifFalse ?? [])
        ].map(node => ({
          id: node.id,
          kind: "reaction" as const,
          type: node.type
        }))
      ]
    : []

export const useRunText = (catalog: Catalog | null, graph: Graph | null) => {
  const { t, i18n } = useTranslation()

  const translate: Translate = key => {
    for (const language of [i18n.language, "en"]) {
      const value: unknown = i18n.getResource(language, "translation", key)
      if (typeof value === "string") return value
    }
  }
  const labels = catalogLabels(translate)
  const nodes = graphNodes(graph)

  const nodeOf = (id: string) => nodes.find(node => node.id === id)

  const entryOf = (node: RunNode | undefined) =>
    node && catalog ? findType(catalog, node.kind, node.type) : undefined

  const title = (node: RunNode | undefined) => {
    if (!node) return t("run.deletedStep")
    const entry = entryOf(node)
    if (entry) return labels.type(entry.type)
    return humanize(node.type.split(".").at(-1) ?? node.type)
  }

  const serviceName = (node: RunNode | undefined) => {
    const entry = entryOf(node)
    if (entry) return labels.service(entry.service)
    return node ? humanize(serviceOf(node.type)) : null
  }

  const keyLabel = (nodeId: string, key: string) => {
    const entry = entryOf(nodeOf(nodeId))
    return entry ? labels.key(entry.type, key) : humanize(key)
  }

  const readable = (text: string) =>
    text.replace(referencePattern, (_, node: string, key: string) =>
      keyLabel(node, key)
    )

  const quoted = (text: string) => t("run.quoted", { value: readable(text) })

  const missing = (reference: string) => {
    const [node = "", key = ""] = reference.split(".")
    const source = nodeOf(node)
    return t("run.missingBody", {
      value: keyLabel(node, key),
      step: node === "trigger" ? t("run.trigger") : title(source)
    })
  }

  const conditionSentence = () => {
    const condition = graph?.condition
    if (!condition) return null
    return t("run.conditionSentence", {
      left: quoted(condition.left),
      operator: t(`builder.operators.${condition.operator}`),
      right: quoted(condition.right)
    })
  }

  return { nodeOf, title, serviceName, missing, conditionSentence }
}

export type RunText = ReturnType<typeof useRunText>
