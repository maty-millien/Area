import {
  type ComponentRef,
  type ComponentType,
  type ReactNode,
  type Ref,
  useState
} from "react"
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native"
import type { SvgProps } from "react-native-svg"

import { ui, useColors, useKeyboardFocus } from "../lib/theme"

export function Button({
  ref,
  label,
  accessibleLabel,
  icon: Icon,
  leadingIcon,
  onPress,
  variant = "primary",
  busy = false,
  disabled = false,
  popup
}: {
  ref?: Ref<ComponentRef<typeof Pressable>>
  label: string
  // A longer name for screen readers, which must start with the visible label
  // (WCAG 2.5.3), like "Insert a value into Content" for "Insert a value".
  accessibleLabel?: string
  icon?: ComponentType<SvgProps>
  leadingIcon?: ReactNode
  onPress: () => void
  variant?: "primary" | "secondary" | "ghost"
  busy?: boolean
  disabled?: boolean
  // For a button that opens a list: whether it is open, and the list's id.
  popup?: { kind: "listbox"; expanded: boolean; controls: string }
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
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibleLabel ?? label}
      accessibilityState={{ busy, disabled }}
      aria-haspopup={popup?.kind}
      aria-expanded={popup?.expanded}
      aria-controls={popup?.expanded ? popup.controls : undefined}
      disabled={busy || disabled}
      onPress={onPress}
      {...focusEvents}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        ui.control,
        styles.button,
        Icon ? styles.iconButton : undefined,
        {
          backgroundColor: hovered ? hoverFill : fill,
          opacity: disabled
            ? 0.45
            : pressed || busy
              ? 0.8
              : hovered && variant === "primary"
                ? 0.9
                : 1
        },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      {busy ? <ActivityIndicator color={ink} /> : leadingIcon}
      {Icon && !busy ? (
        <Icon width={20} height={20} fill={ink} aria-hidden />
      ) : null}
      {!Icon ? (
        <Text style={[ui.label, ui.trim, { color: ink }]}>{label}</Text>
      ) : null}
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
  },
  iconButton: { width: 44, height: 44, paddingHorizontal: 0 }
})
