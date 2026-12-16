import type { ComponentType, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"
import type { SvgProps } from "react-native-svg"
import CheckIcon from "rn-remixicon/check-line"
import CloseIcon from "rn-remixicon/close-line"
import FlashIcon from "rn-remixicon/flashlight-line"
import BranchIcon from "rn-remixicon/git-branch-line"
import SkipIcon from "rn-remixicon/skip-forward-line"
import SubtractIcon from "rn-remixicon/subtract-line"

import type { Graph, Run, RunStep } from "../api/types"
import { formatDuration, formatTime } from "../lib/format"
import { serviceOf } from "../lib/services"
import { ui, useColors } from "../lib/theme"
import { connectProvider, type RunNode, type RunText } from "./run-text"
import { ServiceIcon } from "./service-icon"

type State = "fired" | "succeeded" | "failed" | "skipped" | "notRun"

const looks: Record<
  State,
  { tone: "success" | "error" | "muted"; icon: ComponentType<SvgProps> }
> = {
  fired: { tone: "success", icon: FlashIcon },
  succeeded: { tone: "success", icon: CheckIcon },
  failed: { tone: "error", icon: CloseIcon },
  skipped: { tone: "muted", icon: SkipIcon },
  notRun: { tone: "muted", icon: SubtractIcon }
}

function StateChip({ state, label }: { state: State; label?: string }) {
  const colors = useColors()
  const { t } = useTranslation()
  const { tone, icon: Icon } = looks[state]
  const [bg, fg] =
    tone === "muted"
      ? [colors.subtle, colors.muted]
      : [colors[`${tone}Bg`], colors[`${tone}Fg`]]
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Icon width={14} height={14} fill={fg} aria-hidden />
      <Text style={[ui.hint, { color: fg }]}>
        {label ?? t(`run.state.${state}`)}
      </Text>
    </View>
  )
}

function ConditionIcon({ size }: { size: number }) {
  const colors = useColors()
  return (
    <View
      aria-hidden
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: colors.subtle
        }
      ]}
    >
      <BranchIcon width={size * 0.56} height={size * 0.56} fill={colors.text} />
    </View>
  )
}

function Row({
  icon,
  overline,
  title,
  meta,
  state,
  stateLabel,
  detail,
  last,
  compact = false,
  children
}: {
  icon: ReactNode
  overline?: string
  title: string
  meta?: string | null
  state: State
  stateLabel?: string
  detail?: string | null
  last: boolean
  compact?: boolean
  children?: ReactNode
}) {
  const colors = useColors()
  const dim = state === "skipped" || state === "notRun"
  return (
    <View role="listitem" style={styles.row}>
      <View style={styles.rail}>
        <View style={dim && styles.dim}>{icon}</View>
        {last ? null : (
          <View style={[styles.line, { backgroundColor: colors.border }]} />
        )}
      </View>
      <View
        style={[styles.body, !last && styles.spaced, compact && styles.tight]}
      >
        {overline ? (
          <Text style={[ui.hint, { color: colors.muted }]}>{overline}</Text>
        ) : null}
        <Text style={[ui.label, { color: dim ? colors.muted : colors.text }]}>
          {title}
        </Text>
        <View style={styles.meta}>
          <StateChip state={state} label={stateLabel} />
          {meta ? (
            <Text style={[ui.body, styles.number, { color: colors.muted }]}>
              {meta}
            </Text>
          ) : null}
        </View>
        {detail ? (
          <Text style={[ui.body, { color: colors.errorFg }]}>{detail}</Text>
        ) : null}
        {children}
      </View>
    </View>
  )
}

const join = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(" · ")

export function RunTimeline({
  run,
  graph,
  text
}: {
  run: Run
  graph: Graph | null
  text: RunText
}) {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  const stepOf = (id: string) => run.steps.find(step => step.nodeId === id)
  const duration = (step: RunStep | undefined) =>
    step ? formatDuration(step.startedAt, step.finishedAt, i18n.language) : null
  const errorText = (step: RunStep | undefined) => {
    if (step?.status !== "failed" || !step.error) return null
    const provider = connectProvider(step.error)
    if (provider) return t("run.notConnected", { name: provider })
    if (run.failure?.nodeId === step.nodeId && run.failure.missingKey)
      return t("run.missingShort")
    return step.error
  }

  const nodeRow = (
    node: RunNode | undefined,
    step: RunStep | undefined,
    state: State,
    last: boolean,
    fallbackTitle?: string,
    compact = false
  ) => (
    <Row
      key={node?.id ?? step?.nodeId}
      icon={
        <ServiceIcon
          service={node ? serviceOf(node.type) : ""}
          size={compact ? 28 : 36}
        />
      }
      title={node ? text.title(node) : (fallbackTitle ?? text.title(node))}
      meta={join(
        text.serviceName(node),
        state === "succeeded" || state === "failed" ? duration(step) : null
      )}
      state={state}
      detail={errorText(step)}
      last={last}
      compact={compact}
    />
  )

  if (!graph)
    return (
      <View role="list">
        {run.steps.map((step, index) => {
          const last = index === run.steps.length - 1
          return step.nodeId === "condition" ? (
            <Row
              key={step.nodeId}
              icon={<ConditionIcon size={36} />}
              title={t("run.condition")}
              state={step.status}
              stateLabel={
                step.branch ? t(`run.result.${step.branch}`) : undefined
              }
              last={last}
            />
          ) : (
            nodeRow(
              undefined,
              step,
              step.status,
              last,
              t("run.unknownStep", { number: index + 1 })
            )
          )
        })}
      </View>
    )

  const known = new Set([
    "condition",
    graph.trigger.id,
    ...graph.steps.map(node => node.id),
    ...(graph.condition?.ifTrue ?? []).map(node => node.id),
    ...(graph.condition?.ifFalse ?? []).map(node => node.id)
  ])
  const orphans = run.steps.filter(step => !known.has(step.nodeId))
  const condition = graph.condition
  const conditionStep = stepOf("condition")
  const stateOf = (id: string): State => stepOf(id)?.status ?? "notRun"
  const trigger = text.nodeOf(graph.trigger.id)

  const branch = (which: "true" | "false") => {
    if (!condition) return null
    const nodes = which === "true" ? condition.ifTrue : condition.ifFalse
    const taken = conditionStep?.branch === which
    const decided = conditionStep?.branch !== undefined
    return (
      <View
        key={which}
        style={[
          styles.branch,
          { backgroundColor: taken ? colors.page : "transparent" }
        ]}
      >
        <View style={styles.branchHeader}>
          <Text
            style={[ui.label, { color: taken ? colors.text : colors.muted }]}
          >
            {t(`run.branch.${which}`)}
          </Text>
          {decided ? (
            <StateChip
              state={taken ? "succeeded" : "skipped"}
              label={t(taken ? "run.branchTaken" : "run.branchSkipped")}
            />
          ) : null}
        </View>
        {nodes.length === 0 ? (
          <Text style={[ui.body, { color: colors.muted }]}>
            {t("run.emptyBranch")}
          </Text>
        ) : (
          <View role="list">
            {nodes.map((node, index) =>
              nodeRow(
                text.nodeOf(node.id),
                stepOf(node.id),
                taken ? stateOf(node.id) : decided ? "skipped" : "notRun",
                index === nodes.length - 1,
                undefined,
                !taken
              )
            )}
          </View>
        )}
      </View>
    )
  }

  return (
    <View role="list">
      <Row
        icon={<ServiceIcon service={serviceOf(graph.trigger.type)} />}
        overline={t("run.trigger")}
        title={text.title(trigger)}
        meta={join(
          text.serviceName(trigger),
          formatTime(run.startedAt, i18n.language)
        )}
        state="fired"
        last={graph.steps.length === 0 && !condition && orphans.length === 0}
      />
      {graph.steps.map((node, index) =>
        nodeRow(
          text.nodeOf(node.id),
          stepOf(node.id),
          stateOf(node.id),
          index === graph.steps.length - 1 && !condition && orphans.length === 0
        )
      )}
      {condition ? (
        <Row
          icon={<ConditionIcon size={36} />}
          overline={t("run.condition")}
          title={text.conditionSentence() ?? t("run.condition")}
          state={conditionStep?.status ?? "notRun"}
          stateLabel={
            conditionStep?.branch
              ? t(`run.result.${conditionStep.branch}`)
              : undefined
          }
          detail={errorText(conditionStep)}
          last={orphans.length === 0}
        >
          <View style={styles.branches}>
            {branch("true")}
            {branch("false")}
          </View>
        </Row>
      ) : null}
      {orphans.map((step, index) =>
        nodeRow(undefined, step, step.status, index === orphans.length - 1)
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 14 },
  rail: { alignItems: "center" },
  line: { flex: 1, width: 2, marginTop: 6, borderRadius: 1 },
  body: { flex: 1, minWidth: 0, gap: 6, paddingTop: 2 },
  spaced: { paddingBottom: 22 },
  tight: { gap: 4, paddingTop: 0 },
  dim: { opacity: 0.55 },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  number: { fontVariant: ["tabular-nums"] },
  tile: {
    alignItems: "center",
    justifyContent: "center",
    borderCurve: "continuous"
  },
  branches: { gap: 8, marginTop: 8 },
  branch: { borderRadius: 14, padding: 14, gap: 12 },
  branchHeader: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8
  }
})
