import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"

import { ui, useColors } from "../lib/theme"
import { Button } from "./button"

export function Alert({
  tone,
  title,
  children,
  action
}: {
  tone: "error" | "success"
  title: string
  children?: ReactNode
  action?: { label: string; onPress: () => void }
}) {
  const colors = useColors()
  return (
    <View
      role="alert"
      style={[styles.alert, { backgroundColor: colors[`${tone}Bg`] }]}
    >
      <View style={styles.text}>
        <Text style={[ui.label, ui.trim, { color: colors[`${tone}Fg`] }]}>
          {title}
        </Text>
        {children ? (
          <Text style={[ui.body, ui.trim, { color: colors.muted }]}>
            {children}
          </Text>
        ) : null}
      </View>
      {action ? <Button variant="secondary" {...action} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  alert: {
    borderRadius: 18,
    padding: 18,
    gap: 12,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap"
  },
  text: { flex: 1, minWidth: 180, gap: 8 }
})
