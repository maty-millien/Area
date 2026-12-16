import { StyleSheet, Text, type TextStyle, useColorScheme } from "react-native"

import { serviceLook, tintFill } from "../lib/services"
import { font, useColors } from "../lib/theme"
import type { Segment } from "./workflow-text"

export function SegmentText({
  segments,
  style,
  lines
}: {
  segments: Segment[]
  style?: TextStyle | TextStyle[]
  lines?: number
}) {
  return (
    <Text numberOfLines={lines} style={style}>
      {segments.map(segment =>
        segment.kind === "text" ? (
          segment.text
        ) : (
          <Chip
            key={segment.key}
            label={segment.label}
            service={segment.service}
          />
        )
      )}
    </Text>
  )
}

function Chip({ label, service }: { label: string; service: string }) {
  const colors = useColors()
  const look = serviceLook(service)
  const tint = useColorScheme() === "dark" ? look.dark : look.light
  return (
    <Text
      style={[
        styles.chip,
        { backgroundColor: tintFill(tint, colors.surface), color: colors.text }
      ]}
    >
      {`\u00A0${label.replaceAll(" ", "\u00A0")}\u00A0`}
    </Text>
  )
}

const styles = StyleSheet.create({
  chip: {
    fontFamily: font.semibold,
    borderRadius: 6,
    paddingHorizontal: 2,
    paddingVertical: 1
  }
})
