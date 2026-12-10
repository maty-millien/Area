import { Link, type Href } from "expo-router"
import { useState } from "react"
import { Pressable, StyleSheet, Text } from "react-native"

import { ui, useColors, useKeyboardFocus } from "../lib/theme"

export function TextLink({ href, label }: { href: Href; label: string }) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Link href={href} asChild>
      <Pressable
        hitSlop={14}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        {...focusEvents}
        style={StyleSheet.flatten([
          styles.target,
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineColor: colors.secondary
          }
        ])}
      >
        <Text
          style={[
            ui.label,
            styles.link,
            { color: hovered ? colors.text : colors.secondary }
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Link>
  )
}

const styles = StyleSheet.create({
  target: { borderRadius: 4, outlineOffset: 2 },
  link: { textDecorationLine: "underline" }
})
