import { StyleSheet, Text, View, type ViewStyle } from "react-native"

import { font, ui, useColors } from "../lib/theme"
import { countLabel } from "./nav-sections"

export function NavBadge({
  count,
  style
}: {
  count: number
  style?: ViewStyle
}) {
  const colors = useColors()
  if (count === 0) return null
  return (
    <View
      aria-hidden
      style={[styles.badge, { backgroundColor: colors.accent }, style]}
    >
      <Text style={[styles.text, ui.trim, { color: colors.onAccent }]}>
        {countLabel(count)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center"
  },
  text: {
    fontFamily: font.bold,
    fontSize: 11,
    fontVariant: ["tabular-nums"]
  }
})
