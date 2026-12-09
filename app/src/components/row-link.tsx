import { type Href, Link } from "expo-router"
import { type ReactNode, useState } from "react"
import { Pressable, StyleSheet, type ViewStyle } from "react-native"

import { useColors, useKeyboardFocus } from "../lib/theme"

export function RowLink({
  href,
  label,
  style,
  children
}: {
  href: Href
  label: string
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
        aria-label={label}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        {...focusEvents}
        style={StyleSheet.flatten([
          styles.row,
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
  row: { minHeight: 48, justifyContent: "center", borderRadius: 12 }
})
