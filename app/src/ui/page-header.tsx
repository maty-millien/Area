import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"

import { ui, useColors } from "@/src/lib/theme"
import { Heading } from "@/src/ui/heading"

export function PageHeader({
  title,
  subtitle,
  actions
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  const colors = useColors()
  return (
    <View style={styles.header}>
      <View style={styles.text}>
        <Heading>{title}</Heading>
        {subtitle ? (
          <Text style={[ui.body, { color: colors.muted }]}>{subtitle}</Text>
        ) : null}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 14,
    marginBottom: 6
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 260, gap: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 }
})
