import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import type { RunStatus } from "@/src/api/types"
import { ui, useColors } from "@/src/lib/theme"

const tones = {
  running: "info",
  succeeded: "success",
  failed: "error"
} as const satisfies Record<RunStatus, string>

export function StatusBadge({ status }: { status: RunStatus }) {
  const colors = useColors()
  const { t } = useTranslation()
  const tone = tones[status]
  const fg = colors[`${tone}Fg`]
  return (
    <View style={[styles.badge, { backgroundColor: colors[`${tone}Bg`] }]}>
      <View aria-hidden style={[styles.dot, { backgroundColor: fg }]} />
      <Text style={[ui.hint, { color: fg }]}>{t(`runs.status.${status}`)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8
  },
  dot: { width: 6, height: 6, borderRadius: 3 }
})
