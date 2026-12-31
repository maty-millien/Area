import { type ComponentRef, useRef } from "react"
import {
  type KeyDownEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native"

import { ui, useColors, useKeyboardFocus } from "@/src/lib/theme"

type Option<T extends string> = { value: T; label: string; lang?: string }
type SegmentRef = ComponentRef<typeof Pressable>

const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }

function Segment({
  ref,
  label,
  lang,
  checked,
  onPress,
  onKeyDown
}: {
  ref: (element: SegmentRef | null) => void
  label: string
  lang?: string
  checked: boolean
  onPress: () => void
  onKeyDown: (event: KeyDownEvent) => void
}) {
  const colors = useColors()
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Pressable
      ref={ref}
      role="radio"
      {...{ lang }}
      aria-checked={checked}
      tabIndex={Platform.OS === "web" && !checked ? -1 : 0}
      onPress={onPress}
      onKeyDown={onKeyDown}
      {...focusEvents}
      style={[
        styles.segment,
        checked && { backgroundColor: colors.surface },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <Text
        numberOfLines={1}
        style={[ui.label, { color: checked ? colors.text : colors.muted }]}
      >
        {label}
      </Text>
    </Pressable>
  )
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string
  options: readonly Option<T>[]
  value: T
  onChange: (value: T) => void
}) {
  const colors = useColors()
  const refs = useRef<(SegmentRef | null)[]>([])

  const onKeyDown = (index: number) => (event: KeyDownEvent) => {
    const step = steps[event.nativeEvent.key]
    if (step === undefined) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    const target = options[next]
    if (!target) return
    onChange(target.value)
    refs.current[next]?.focus()
  }

  return (
    <View
      role="radiogroup"
      aria-label={label}
      style={[styles.group, { backgroundColor: colors.subtle }]}
    >
      {options.map((option, index) => (
        <Segment
          key={option.value}
          ref={element => {
            refs.current[index] = element
          }}
          label={option.label}
          lang={option.lang}
          checked={option.value === value}
          onPress={() => onChange(option.value)}
          onKeyDown={onKeyDown(index)}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  group: {
    flexDirection: "row",
    alignSelf: "flex-start",
    borderRadius: 12,
    padding: 3,
    gap: 3
  },
  segment: {
    minHeight: 32,
    paddingHorizontal: 14,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center"
  }
})
