import { StyleSheet, Text } from "react-native"

import { font, ui, useColors } from "../lib/theme"

declare module "react-native" {
  interface TextProps {
    "aria-level"?: number
  }
}

export function Heading({
  id,
  level = 1,
  center = false,
  children
}: {
  id?: string
  level?: 1 | 2 | 3
  center?: boolean
  children: string
}) {
  const colors = useColors()
  return (
    <Text
      id={id}
      role="heading"
      aria-level={level}
      style={[
        level === 1 ? ui.title : styles.card,
        center && styles.center,
        { color: colors.text }
      ]}
    >
      {children}
    </Text>
  )
}

const styles = StyleSheet.create({
  card: { fontFamily: font.bold, fontSize: 16 },
  center: { textAlign: "center" }
})
