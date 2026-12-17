import { useRouter } from "expo-router"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, Text, View } from "react-native"
import ErrorIcon from "rn-remixicon/error-warning-line"

import type { Run } from "@/src/api/types"
import { connectProvider, type RunText } from "@/src/features/runs/text"
import { ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"

export function RunFailure({
  failure,
  workflowId,
  editable,
  text
}: {
  failure: NonNullable<Run["failure"]>
  workflowId: string
  editable: boolean
  text: RunText
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const router = useRouter()
  const provider = connectProvider(failure.message)
  const step = failure.nodeId
    ? failure.nodeId === "condition"
      ? t("run.condition")
      : text.title(text.nodeOf(failure.nodeId))
    : null

  const body = !failure.nodeId
    ? t("run.interrupted")
    : provider
      ? t("run.connectBody", { name: provider })
      : failure.missingKey
        ? text.missing(failure.missingKey)
        : t("run.otherBody")

  const edit = () =>
    router.navigate({
      pathname: "/workflows/[id]/edit",
      params: { id: workflowId }
    })

  return (
    <View
      role="alert"
      style={[styles.box, { backgroundColor: colors.errorBg }]}
    >
      <ErrorIcon width={22} height={22} fill={colors.errorFg} aria-hidden />
      <View style={styles.text}>
        <Text style={[ui.label, { color: colors.errorFg }]}>
          {step ? t("run.failedAt", { step }) : t("run.failure")}
        </Text>
        <Text style={[ui.body, { color: colors.text }]}>{body}</Text>
        {failure.nodeId && !provider && !failure.missingKey ? (
          <Text style={[ui.body, { color: colors.muted }]}>
            {t("run.serviceMessage", { message: failure.message })}
          </Text>
        ) : null}
        {provider ? (
          <View style={styles.actions}>
            <Button
              label={t("run.openSettings")}
              accessibleLabel={t("run.openSettingsNamed", { name: provider })}
              onPress={() => router.navigate("/settings")}
            />
          </View>
        ) : failure.nodeId && editable && Platform.OS === "web" ? (
          <View style={styles.actions}>
            <Button label={t("run.editWorkflow")} onPress={edit} />
          </View>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    gap: 12,
    borderRadius: 18,
    padding: 18
  },
  text: { flex: 1, minWidth: 0, gap: 8 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }
})
