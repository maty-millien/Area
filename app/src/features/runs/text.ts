import { type NodeKind, reactionsOf } from "@shared/graph"
import { useTranslation } from "react-i18next"

import type { Graph } from "@/src/api/types"
import {
  type Catalog,
  findType,
  humanize,
  useCatalogLabels
} from "@/src/features/builder/catalog"
import { replaceReferences } from "@/src/features/builder/references"
import { serviceOf } from "@/src/lib/services"

export type RunNode = { id: string; kind: NodeKind; type: string }

export const connectProvider = (message: string) =>
  /^Connect (.+) first$/.exec(message)?.[1] ?? null

const graphNodes = (graph: Graph | null): RunNode[] =>
  graph
    ? [
        { id: graph.trigger.id, kind: "action", type: graph.trigger.type },
        ...reactionsOf(graph).map(node => ({
          id: node.id,
          kind: "reaction" as const,
          type: node.type
        }))
      ]
    : []

export const useRunText = (catalog: Catalog | null, graph: Graph | null) => {
  const { t } = useTranslation()
  const labels = useCatalogLabels()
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
    replaceReferences(text, ({ raw, node, key }) =>
      node ? keyLabel(node, key) : raw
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
