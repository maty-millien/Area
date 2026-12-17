import { useTranslation } from "react-i18next"
import { ActivityIndicator, StyleSheet, Text, View } from "react-native"

import type { RequestError } from "@/src/api/types"
import { ui, useColors } from "@/src/lib/theme"
import { Alert } from "@/src/ui/alert"

export function Loading() {
  const colors = useColors()
  const { t } = useTranslation()
  return (
    <View role="status" style={styles.loading}>
      <ActivityIndicator color={colors.accent} />
      <Text style={[ui.body, { color: colors.muted }]}>
        {t("common.loading")}
      </Text>
    </View>
  )
}

export const useRequestErrorMessage = () => {
  const { t } = useTranslation()
  return (error: RequestError) => {
    if (error.kind === "unreachable") return t("errors.unreachable")
    if (error.status === 404) return t("errors.notFound")
    return t("errors.status", { status: error.status })
  }
}

export function RequestFailure({
  error,
  onRetry
}: {
  error: RequestError
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const message = useRequestErrorMessage()
  return (
    <Alert
      tone="error"
      title={message(error)}
      action={{ label: t("common.retry"), onPress: onRetry }}
    />
  )
}

const styles = StyleSheet.create({
  loading: { flexDirection: "row", alignItems: "center", gap: 8 }
})
