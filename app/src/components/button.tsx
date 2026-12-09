import { useState } from "react"
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native"

import { ui, useColors, useKeyboardFocus } from "../lib/theme"

export function Button({
  label,
  onPress,
  variant = "primary",
  busy = false
}: {
  label: string
  onPress: () => void
  variant?: "primary" | "secondary" | "ghost"
  busy?: boolean
}) {
  const colors = useColors()
  const { focused, ...focusEvents } = useKeyboardFocus()
  const [hovered, setHovered] = useState(false)
  const [fill, hoverFill, ink] = {
    primary: [colors.accent, colors.accent, colors.onAccent],
    secondary: [colors.subtle, colors.border, colors.text],
    ghost: ["transparent", colors.subtle, hovered ? colors.text : colors.muted]
  }[variant]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      {...focusEvents}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        ui.control,
        styles.button,
        {
          backgroundColor: hovered ? hoverFill : fill,
          opacity:
            pressed || busy ? 0.8 : hovered && variant === "primary" ? 0.9 : 1
        },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : null}
      <Text style={[ui.label, ui.trim, { color: ink }]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16
  }
})
