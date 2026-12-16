import {
  type ComponentRef,
  type ComponentType,
  type Ref,
  useState
} from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import type { SvgProps } from "react-native-svg"
import AddIcon from "rn-remixicon/add-line"

import { ui, useColors, useKeyboardFocus } from "../../lib/theme"

export function Line({ height = 20 }: { height?: number }) {
  const colors = useColors()
  return (
    <View
      aria-hidden
      style={[styles.line, { height, backgroundColor: colors.border }]}
    />
  )
}

export function InsertButton({
  label,
  onPress
}: {
  label: string
  onPress: () => void
}) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <View style={styles.insert}>
      <Line height={10} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={8}
        onPress={onPress}
        {...focusEvents}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={[
          styles.round,
          {
            backgroundColor: hovered ? colors.accent : colors.surface
          },
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: 2,
            outlineColor: colors.secondary
          }
        ]}
      >
        <AddIcon
          width={16}
          height={16}
          fill={hovered ? colors.onAccent : colors.muted}
          aria-hidden
        />
      </Pressable>
      <Line height={10} />
    </View>
  )
}

export function Pill({
  ref,
  label,
  accessibleLabel,
  icon: Icon = AddIcon,
  onPress
}: {
  ref?: Ref<ComponentRef<typeof Pressable>>
  label: string
  accessibleLabel?: string
  icon?: ComponentType<SvgProps>
  onPress: () => void
}) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibleLabel ?? label}
      onPress={onPress}
      {...focusEvents}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: hovered ? colors.subtle : colors.surface,
          opacity: pressed ? 0.8 : 1
        },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <Icon width={18} height={18} fill={colors.secondary} aria-hidden />
      <Text style={[ui.label, ui.trim, { color: colors.text }]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  line: { width: 2, alignSelf: "center", borderRadius: 1 },
  insert: { alignItems: "center" },
  round: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20
  }
})
