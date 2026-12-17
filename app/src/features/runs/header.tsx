import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"

import type { Run } from "../../api/types"
import {
  formatDateTime,
  formatDuration,
  formatRelative
} from "../../lib/format"
import { ui, useColors } from "../../lib/theme"
import { StatusBadge } from "../../ui/status-badge"

function RunWhen({ iso }: { iso: string }) {
  const colors = useColors()
  const { i18n } = useTranslation()
  const [hovered, setHovered] = useState(false)
  const full = formatDateTime(iso, i18n.language)
  return (
    <Pressable
      accessible={false}
      focusable={false}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
    >
      <Text aria-label={full} style={[ui.body, { color: colors.muted }]}>
        {formatRelative(iso, i18n.language)}
      </Text>
      {hovered ? (
        <View
          aria-hidden
          style={[styles.tooltip, { backgroundColor: colors.text }]}
        >
          <Text numberOfLines={1} style={[ui.hint, { color: colors.page }]}>
            {full}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}

export function RunMeta({ run }: { run: Run }) {
  const colors = useColors()
  const { i18n } = useTranslation()
  return (
    <View style={styles.meta}>
      <View>
        <StatusBadge status={run.status} />
      </View>
      <RunWhen iso={run.startedAt} />
      {run.finishedAt ? (
        <>
          <Text aria-hidden style={[ui.body, { color: colors.muted }]}>
            ·
          </Text>
          <Text style={[ui.body, styles.number, { color: colors.muted }]}>
            {formatDuration(run.startedAt, run.finishedAt, i18n.language)}
          </Text>
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    zIndex: 1
  },
  tooltip: {
    position: "absolute",
    top: "100%",
    left: 0,
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8
  },
  number: { fontVariant: ["tabular-nums"] }
})
