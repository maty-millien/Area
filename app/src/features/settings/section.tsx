import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"

import { ui, useColors } from "../../lib/theme"
import { Heading } from "../../ui/heading"

export function SettingsSection({
  title,
  intro,
  children
}: {
  title: string
  intro?: string
  children: ReactNode
}) {
  const colors = useColors()
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Heading level={2}>{title}</Heading>
        {intro ? (
          <Text style={[ui.body, { color: colors.muted }]}>{intro}</Text>
        ) : null}
      </View>
      {children}
    </View>
  )
}

export function SettingsCard({ children }: { children: ReactNode }) {
  const colors = useColors()
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: 12, marginTop: 14 },
  heading: { gap: 4, paddingHorizontal: 4 },
  card: { borderRadius: 18, padding: 18, gap: 14 }
})
