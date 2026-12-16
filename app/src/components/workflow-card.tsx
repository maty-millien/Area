import { Link } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"

import type { Workflow } from "../api/types"
import { font, ui, useColors, useKeyboardFocus } from "../lib/theme"
import { Toggle } from "./toggle"
import { FlowIcons } from "./workflow-flow-icons"
import { LastRun } from "./workflow-last-run"

export function WorkflowCard({
  workflow,
  summary,
  onToggle
}: {
  workflow: Workflow
  summary: string | null
  onToggle: (enabled: boolean) => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <View
      role="listitem"
      style={[
        styles.card,
        { backgroundColor: hovered ? colors.subtle : colors.surface },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <Link href={`/workflows/${workflow.id}`} asChild>
        <Pressable
          role="link"
          accessibilityLabel={workflow.name}
          onHoverIn={() => setHovered(true)}
          onHoverOut={() => setHovered(false)}
          {...focusEvents}
          style={StyleSheet.flatten([StyleSheet.absoluteFill, styles.link])}
        />
      </Link>
      <View style={[styles.top, styles.passThrough]}>
        <View style={[styles.titles, styles.inert]}>
          <Text numberOfLines={1} style={[styles.name, { color: colors.text }]}>
            {workflow.name}
          </Text>
          {summary ? (
            <Text numberOfLines={2} style={[ui.body, { color: colors.muted }]}>
              {summary}
            </Text>
          ) : null}
        </View>
        <View style={styles.switch}>
          <Text
            aria-hidden
            style={[ui.hint, styles.inert, { color: colors.muted }]}
          >
            {t(
              workflow.enabled ? "workflows.detail.on" : "workflows.detail.off"
            )}
          </Text>
          <Toggle
            label={t("workflows.toggle", { name: workflow.name })}
            value={workflow.enabled}
            onChange={onToggle}
          />
        </View>
      </View>
      <View style={[styles.bottom, styles.inert]}>
        <FlowIcons graph={workflow.graph} />
        <LastRun run={workflow.lastRun} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 148,
    borderRadius: 18,
    borderCurve: "continuous",
    padding: 18,
    gap: 18,
    justifyContent: "space-between"
  },
  link: { borderRadius: 18 },
  passThrough: { pointerEvents: "box-none" },
  inert: { pointerEvents: "none" },
  top: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  titles: { flex: 1, gap: 4 },
  name: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  switch: { flexDirection: "row", alignItems: "center", gap: 8 },
  bottom: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  }
})
