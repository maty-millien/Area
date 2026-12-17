import { type Href, Link } from "expo-router"
import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View, Pressable, type ViewStyle } from "react-native"
import ArrowIcon from "rn-remixicon/arrow-right-s-line"
import HistoryIcon from "rn-remixicon/history-line"

import type { Run } from "@/src/api/types"
import { useNarrow } from "@/src/features/nav/sections"
import { RelativeTime } from "@/src/features/workflows/time"
import { formatDuration } from "@/src/lib/format"
import { ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"
import { EmptyState } from "@/src/ui/empty-state"
import { StatusBadge } from "@/src/ui/status-badge"

const page = 10

function RunRow({ run, first }: { run: Run; first: boolean }) {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  const narrow = useNarrow()
  const branch = run.steps.find(step => step.nodeId === "condition")?.branch
  const muted = [ui.body, styles.number, { color: colors.muted }]
  return (
    <View
      role="listitem"
      style={
        first ? undefined : [styles.item, { borderTopColor: colors.border }]
      }
    >
      <RowLink href={`/runs/${run.id}`} style={styles.row}>
        <View style={[styles.line, narrow && styles.lineNarrow]}>
          <View style={styles.badge}>
            <StatusBadge status={run.status} />
          </View>
          <RelativeTime
            iso={run.startedAt}
            style={[ui.label, styles.time, { color: colors.text }]}
          />
          <View style={styles.meta}>
            {branch ? (
              <Text style={[ui.body, { color: colors.muted }]}>
                {t("runs.branch", {
                  branch: t(
                    branch === "true"
                      ? "builder.branches.ifTrue"
                      : "workflows.detail.ifFalse"
                  )
                })}
              </Text>
            ) : null}
            {run.finishedAt ? (
              <Text style={muted}>
                {formatDuration(run.startedAt, run.finishedAt, i18n.language)}
              </Text>
            ) : null}
          </View>
          <ArrowIcon
            width={20}
            height={20}
            fill={colors.muted}
            aria-hidden
            style={styles.arrow}
          />
        </View>
        {run.failure ? (
          <Text
            numberOfLines={2}
            style={[
              ui.body,
              !narrow && styles.failure,
              { color: colors.errorFg }
            ]}
          >
            {run.failure.message}
          </Text>
        ) : null}
      </RowLink>
    </View>
  )
}

export function WorkflowRuns({
  runs,
  enabled
}: {
  runs: Run[]
  enabled: boolean
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const [shown, setShown] = useState(page)
  if (runs.length === 0)
    return (
      <EmptyState
        icon={HistoryIcon}
        title={t("runs.emptyTitle")}
        body={t(enabled ? "runs.emptyEnabled" : "runs.emptyDisabled")}
      />
    )
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View role="list">
        {runs.slice(0, shown).map((run, index) => (
          <RunRow key={run.id} run={run} first={index === 0} />
        ))}
      </View>
      {runs.length > shown ? (
        <View style={styles.more}>
          <Button
            variant="ghost"
            label={t("runs.showMore")}
            onPress={() => setShown(count => count + page)}
          />
        </View>
      ) : null}
    </View>
  )
}

function RowLink({
  href,
  style,
  children
}: {
  href: Href
  style?: ViewStyle
  children: ReactNode
}) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Link href={href} asChild>
      <Pressable
        role="link"
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        {...focusEvents}
        style={StyleSheet.flatten([
          styles.linkRow,
          style,
          hovered && { backgroundColor: colors.subtle },
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: -2,
            outlineColor: colors.secondary
          }
        ])}
      >
        {children}
      </Pressable>
    </Link>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 8 },
  item: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
    marginTop: 4
  },
  row: { paddingHorizontal: 10, paddingVertical: 10, gap: 6 },
  line: { flexDirection: "row", alignItems: "center", gap: 12 },
  lineNarrow: { flexWrap: "wrap", rowGap: 6 },
  badge: { width: 96 },
  time: { flexShrink: 1 },
  meta: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    columnGap: 14
  },
  arrow: { flexShrink: 0 },
  failure: { paddingStart: 108 },
  number: { fontVariant: ["tabular-nums"] },
  more: { alignItems: "center", paddingVertical: 4 },
  linkRow: { minHeight: 48, justifyContent: "center", borderRadius: 12 }
})
