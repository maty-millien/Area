import { Link } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"
import ArrowIcon from "rn-remixicon/arrow-right-s-line"
import BranchIcon from "rn-remixicon/git-branch-line"

import type { Workflow, Graph } from "@/src/api/types"
import { flowOf } from "@/src/features/workflows/text"
import { RelativeTime } from "@/src/features/workflows/time"
import { Toggle } from "@/src/features/workflows/toggle"
import { font, ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { ServiceIcon } from "@/src/ui/service-icon"
import { StatusBadge } from "@/src/ui/status-badge"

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

const limit = 5

function FlowIcons({ graph }: { graph: Graph }) {
  const colors = useColors()
  const items = flowOf(graph)
  const shown = items.slice(0, limit)
  const hidden = items.length - shown.length
  return (
    <View aria-hidden style={styles.row}>
      {shown.map((item, index) => (
        <View key={item.key} style={styles.item}>
          {index > 0 ? (
            <ArrowIcon width={16} height={16} fill={colors.muted} />
          ) : null}
          {item.kind === "service" ? (
            <ServiceIcon service={item.service} size={28} />
          ) : (
            <View style={[styles.branch, { backgroundColor: colors.subtle }]}>
              <BranchIcon width={16} height={16} fill={colors.muted} />
            </View>
          )}
        </View>
      ))}
      {hidden > 0 ? (
        <Text style={[ui.hint, { color: colors.muted }]}>+{hidden}</Text>
      ) : null}
    </View>
  )
}

function LastRun({ run }: { run: Workflow["lastRun"] }) {
  const colors = useColors()
  const { t } = useTranslation()
  if (!run)
    return (
      <View style={styles.lastRunRow}>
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
    <View style={styles.lastRunRow}>
      <StatusBadge status={run.status} />
      <RelativeTime
        iso={run.startedAt}
        style={[ui.hint, { color: colors.muted }]}
      />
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
  },
  row: { flexDirection: "row", alignItems: "center", gap: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: 2 },
  branch: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  lastRunRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  never: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 }
})
