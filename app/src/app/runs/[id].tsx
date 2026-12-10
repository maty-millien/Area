import { useLocalSearchParams } from "expo-router"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { ScrollView, StyleSheet, Text, View } from "react-native"

import type { Api } from "../../api/client"
import type { Run, RunStep } from "../../api/types"
import { useRequest } from "../../api/use-request"
import { Heading } from "../../components/heading"
import { Screen } from "../../components/screen"
import { Loading, RequestFailure } from "../../components/status"
import { StatusBadge } from "../../components/status-badge"
import { formatDateTime, formatDuration } from "../../lib/format"
import { ui, useColors } from "../../lib/theme"

function Failure({ failure }: { failure: NonNullable<Run["failure"]> }) {
  const colors = useColors()
  const { t } = useTranslation()
  return (
    <View style={[styles.card, { backgroundColor: colors.errorBg }]}>
      <Heading level={2}>{t("run.failure")}</Heading>
      <Text style={[ui.body, { color: colors.text }]}>{failure.message}</Text>
      <Text style={[ui.body, { color: colors.text }]}>
        {failure.nodeId
          ? t("run.failedNode", { node: failure.nodeId })
          : t("run.interrupted")}
      </Text>
      {failure.missingKey ? (
        <Text style={[ui.label, { color: colors.errorFg }]}>
          {t("run.missingKey", { key: failure.missingKey })}
        </Text>
      ) : null}
    </View>
  )
}

function Step({ step, first }: { step: RunStep; first: boolean }) {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  return (
    <View
      role="listitem"
      style={[
        styles.step,
        !first && { borderTopWidth: 1, borderTopColor: colors.border }
      ]}
    >
      <Text style={[ui.label, { color: colors.text }]}>
        {step.nodeId === "condition" ? t("run.condition") : step.nodeId}
      </Text>
      <StatusBadge status={step.status} />
      {step.branch ? (
        <Text style={[ui.body, { color: colors.text }]}>
          {t("run.conditionResult", { result: t(`run.branch.${step.branch}`) })}
        </Text>
      ) : null}
      <Text style={[ui.body, styles.number, { color: colors.muted }]}>
        {formatDuration(step.startedAt, step.finishedAt, i18n.language)}
      </Text>
      {step.error ? (
        <Text style={[ui.body, { color: colors.errorFg }]}>{step.error}</Text>
      ) : null}
    </View>
  )
}

export default function RunDetail() {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const run = useRequest(
    useCallback((api: Api) => api.api.runs({ id }).get(), [id])
  )

  return (
    <Screen title={t("run.title")}>
      {run.error ? (
        <RequestFailure error={run.error} onRetry={run.refetch} />
      ) : null}
      {run.loading && !run.data ? <Loading /> : null}
      {run.data ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Heading level={2}>{t("run.summary")}</Heading>
            <StatusBadge status={run.data.status} />
            <Text style={[ui.body, { color: colors.text }]}>
              {t("runs.started", {
                date: formatDateTime(run.data.startedAt, i18n.language)
              })}
            </Text>
            {run.data.finishedAt ? (
              <Text style={[ui.body, styles.number, { color: colors.muted }]}>
                {t("runs.duration", {
                  duration: formatDuration(
                    run.data.startedAt,
                    run.data.finishedAt,
                    i18n.language
                  )
                })}
              </Text>
            ) : null}
          </View>
          {run.data.failure ? <Failure failure={run.data.failure} /> : null}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Heading level={2}>{t("run.steps")}</Heading>
            {run.data.steps.length === 0 ? (
              <Text style={[ui.body, { color: colors.muted }]}>
                {t("run.noSteps")}
              </Text>
            ) : (
              <View role="list">
                {run.data.steps.map((step, index) => (
                  <Step key={step.nodeId} step={step} first={index === 0} />
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  card: { borderRadius: 18, padding: 18, gap: 10 },
  step: { gap: 6, paddingVertical: 10 },
  number: { fontVariant: ["tabular-nums"] }
})
