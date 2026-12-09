import { type ComponentRef, type Ref, useRef } from "react"
import {
  type KeyDownEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native"

import { ui, useColors, useKeyboardFocus } from "../lib/theme"

type Option<T extends string> = { value: T; label: string }
type RadioRef = ComponentRef<typeof Pressable>

const steps: Record<string, number> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1
}

function Radio({
  ref,
  label,
  checked,
  onPress,
  onKeyDown
}: {
  ref: Ref<RadioRef>
  label: string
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
      aria-checked={checked}
      tabIndex={Platform.OS === "web" && !checked ? -1 : 0}
      onPress={onPress}
      onKeyDown={onKeyDown}
      {...focusEvents}
      style={[
        styles.option,
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <View
        aria-hidden
        style={[
          styles.circle,
          { borderColor: checked ? colors.accent : colors.muted }
        ]}
      >
        {checked ? (
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
        ) : null}
      </View>
      <Text style={[ui.label, { color: colors.text }]}>{label}</Text>
    </Pressable>
  )
}

export function RadioGroup<T extends string>({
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
  const refs = useRef<(RadioRef | null)[]>([])

  const onKeyDown = (index: number) => (event: KeyDownEvent) => {
    const { key } = event.nativeEvent
    const option = options[index]
    if (key === " " && option) {
      event.preventDefault()
      onChange(option.value)
      return
    }
    const step = steps[key]
    if (step === undefined) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    const target = options[next]
    if (!target) return
    onChange(target.value)
    refs.current[next]?.focus()
  }

  return (
    <View role="radiogroup" aria-label={label} style={styles.group}>
      {options.map((option, index) => (
        <Radio
          key={option.value}
          ref={element => {
            refs.current[index] = element
          }}
          label={option.label}
          checked={option.value === value}
          onPress={() => onChange(option.value)}
          onKeyDown={onKeyDown(index)}
        />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: 4 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 12
  },
  circle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center"
  },
  dot: { width: 10, height: 10, borderRadius: 5 }
})
