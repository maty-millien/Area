import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import type { Workflow } from "../api/types"
import { ui, useColors } from "../lib/theme"
import { StatusBadge } from "./status-badge"
import { RelativeTime } from "./workflow-time"

export function LastRun({ run }: { run: Workflow["lastRun"] }) {
  const colors = useColors()
  const { t } = useTranslation()
  if (!run)
    return (
      <View style={styles.row}>
        <View
          aria-hidden
          style={[styles.never, { borderColor: colors.muted }]}
        />
        <Text style={[ui.hint, { color: colors.muted }]}>
          {t("workflows.never")}
        </Text>
      </View>
    )
  return (
    <View style={styles.row}>
      <StatusBadge status={run.status} />
      <RelativeTime
        iso={run.startedAt}
        style={[ui.hint, { color: colors.muted }]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  never: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 }
})
