import { Fragment } from "react"
import { useTranslation } from "react-i18next"
import {
  StyleSheet,
  Text,
  View,
  type TextStyle,
  useColorScheme
} from "react-native"
import BranchIcon from "rn-remixicon/git-branch-line"

import type { Graph, Reaction } from "@/src/api/types"
import { useNarrow } from "@/src/features/nav/sections"
import type { Segment, WorkflowText } from "@/src/features/workflows/text"
import { serviceOf, serviceLook, tintFill } from "@/src/lib/services"
import { font, ui, useColors } from "@/src/lib/theme"
import { ServiceIcon } from "@/src/ui/service-icon"

type NodeKind = "action" | "reaction"

function Connector() {
  const colors = useColors()
  return (
    <View
      aria-hidden
      style={[styles.connector, { backgroundColor: colors.border }]}
    />
  )
}

function NodeCard({
  graph,
  kind,
  node,
  overline,
  text
}: {
  graph: Graph
  kind: NodeKind
  node: { type: string; params: Record<string, unknown> }
  overline: string
  text: WorkflowText
}) {
  const colors = useColors()
  const narrow = useNarrow()
  const service = text.serviceLabel(kind, node.type)
  const params = text.paramLines(graph, kind, node)
  return (
    <View
      role="listitem"
      style={[styles.card, { backgroundColor: colors.surface }]}
    >
      <ServiceIcon service={serviceOf(node.type)} size={40} />
      <View style={styles.body}>
        <View style={styles.titles}>
          <Text style={[ui.hint, { color: colors.muted }]}>
            {service ? `${overline} · ${service}` : overline}
          </Text>
          <Text style={[styles.title, { color: colors.text }]}>
            {text.typeLabel(kind, node.type)}
          </Text>
        </View>
        {params.length > 0 ? (
          <View style={styles.params}>
            {params.map(param => (
              <View
                key={param.name}
                style={[styles.param, narrow && styles.paramNarrow]}
              >
                <Text
                  style={[
                    ui.body,
                    styles.paramLabel,
                    narrow && styles.paramLabelNarrow,
                    { color: colors.muted }
                  ]}
                >
                  {param.label}
                </Text>
                <SegmentText
                  segments={param.segments}
                  lines={4}
                  style={[ui.body, styles.paramValue, { color: colors.text }]}
                />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  )
}

function Branch({
  graph,
  title,
  nodes,
  tone,
  text
}: {
  graph: Graph
  title: string
  nodes: Reaction[]
  tone: "success" | "muted"
  text: WorkflowText
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const ink = tone === "success" ? colors.successFg : colors.text
  return (
    <View style={styles.branch}>
      <Connector />
      <View
        style={[
          styles.branchLabel,
          {
            backgroundColor:
              tone === "success" ? colors.successBg : colors.surface
          }
        ]}
      >
        <Text style={[ui.hint, { color: ink }]}>{title}</Text>
      </View>
      {nodes.length === 0 ? (
        <>
          <Connector />
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("workflows.detail.emptyBranch")}
            </Text>
          </View>
        </>
      ) : (
        <View role="list" aria-label={title}>
          {nodes.map((node, index) => (
            <Fragment key={node.id}>
              <Connector />
              <NodeCard
                graph={graph}
                kind="reaction"
                node={node}
                overline={t("workflows.detail.step", { number: index + 1 })}
                text={text}
              />
            </Fragment>
          ))}
        </View>
      )}
    </View>
  )
}

export function WorkflowDiagram({
  graph,
  text
}: {
  graph: Graph
  text: WorkflowText
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const narrow = useNarrow()
  const { condition } = graph
  const sentence: Segment[] | null = condition
    ? [
        { kind: "text", text: `${t("workflows.detail.if")} ` },
        ...text.segmentsOf(graph, condition.left),
        {
          kind: "text",
          text: ` ${t(`workflows.detail.operators.${condition.operator}`)} ${t(
            "workflows.detail.quoted",
            { text: condition.right }
          )}`
        }
      ]
    : null
  return (
    <View>
      <View role="list">
        <NodeCard
          graph={graph}
          kind="action"
          node={graph.trigger}
          overline={t("workflows.detail.trigger")}
          text={text}
        />
        {graph.steps.map((step, index) => (
          <Fragment key={step.id}>
            <Connector />
            <NodeCard
              graph={graph}
              kind="reaction"
              node={step}
              overline={t("workflows.detail.step", { number: index + 1 })}
              text={text}
            />
          </Fragment>
        ))}
      </View>
      {condition && sentence ? (
        <>
          <Connector />
          <View style={[styles.condition, { backgroundColor: colors.surface }]}>
            <View
              aria-hidden
              style={[styles.conditionIcon, { backgroundColor: colors.subtle }]}
            >
              <BranchIcon width={22} height={22} fill={colors.text} />
            </View>
            <SegmentText
              segments={sentence}
              style={[styles.sentence, { color: colors.text }]}
            />
          </View>
          <View style={[styles.branches, narrow && styles.branchesNarrow]}>
            <Branch
              graph={graph}
              title={t("builder.branches.ifTrue")}
              nodes={condition.ifTrue}
              tone="success"
              text={text}
            />
            <Branch
              graph={graph}
              title={t("workflows.detail.ifFalse")}
              nodes={condition.ifFalse}
              tone="muted"
              text={text}
            />
          </View>
        </>
      ) : null}
    </View>
  )
}

function SegmentText({
  segments,
  style,
  lines
}: {
  segments: Segment[]
  style?: TextStyle | TextStyle[]
  lines?: number
}) {
  return (
    <Text numberOfLines={lines} style={style}>
      {segments.map(segment =>
        segment.kind === "text" ? (
          segment.text
        ) : (
          <Chip
            key={segment.key}
            label={segment.label}
            service={segment.service}
          />
        )
      )}
    </Text>
  )
}

function Chip({ label, service }: { label: string; service: string }) {
  const colors = useColors()
  const look = serviceLook(service)
  const tint = useColorScheme() === "dark" ? look.dark : look.light
  return (
    <Text
      style={[
        styles.chip,
        { backgroundColor: tintFill(tint, colors.surface), color: colors.text }
      ]}
    >
      {`\u00A0${label.replaceAll(" ", "\u00A0")}\u00A0`}
    </Text>
  )
}

const styles = StyleSheet.create({
  connector: { width: 2, height: 18, marginStart: 35, borderRadius: 1 },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderCurve: "continuous"
  },
  body: { flex: 1, gap: 12, minWidth: 0 },
  titles: { gap: 4, minHeight: 40, justifyContent: "center" },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  params: { gap: 8 },
  param: { flexDirection: "row", gap: 12 },
  paramNarrow: { flexDirection: "column", gap: 2 },
  paramLabel: { width: 150 },
  paramLabelNarrow: { width: "auto" },
  paramValue: { flex: 1 },
  condition: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 18,
    borderCurve: "continuous"
  },
  conditionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center"
  },
  sentence: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 24
  },
  branches: { flexDirection: "row", gap: 14 },
  branchesNarrow: { flexDirection: "column", gap: 0 },
  branch: { flex: 1, minWidth: 0 },
  branchLabel: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginStart: 16
  },
  empty: { padding: 16, borderRadius: 18 },
  chip: {
    fontFamily: font.semibold,
    borderRadius: 6,
    paddingHorizontal: 2,
    paddingVertical: 1
  }
})
