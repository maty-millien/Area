import {
  type ComponentRef,
  type Ref,
  useId,
  useImperativeHandle,
  useRef,
  useState
} from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import ArrowDownIcon from "rn-remixicon/arrow-down-s-line"

import type { Focusable, ListGroup } from "../lib/listbox"
import { font, ui, useColors, useKeyboardFocus } from "../lib/theme"
import { Listbox } from "./listbox"

// A choice among options, drawn like a field. React Native has no select, and
// the builder can't use a web-only one, so this is a button that opens an
// inline listbox under it. The button is named by the visible label and the
// current value together (aria-labelledby), so a screen reader says
// "Service, Discord" without any extra text to translate.
export type { Focusable }

export function Select({
  ref,
  label,
  placeholder,
  value,
  valueLabel,
  groups,
  onChange,
  error
}: {
  ref?: Ref<Focusable>
  label: string
  placeholder: string
  value: string | null
  valueLabel?: string
  groups: readonly ListGroup[]
  onChange: (value: string) => void
  error?: string
}) {
  const colors = useColors()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  const button = useRef<ComponentRef<typeof Pressable>>(null)
  const current = groups
    .flatMap(group => group.options)
    .find(option => option.value === value)

  useImperativeHandle(ref, () => ({ focus: () => button.current?.focus() }), [])

  const close = () => {
    setOpen(false)
    button.current?.focus()
  }

  return (
    <View style={styles.field}>
      <Text id={`${id}-label`} style={[ui.label, { color: colors.text }]}>
        {label}
      </Text>
      <Pressable
        ref={button}
        role="button"
        aria-labelledby={`${id}-label ${id}-value${error ? ` ${id}-error` : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        onPress={() => setOpen(previous => !previous)}
        {...focusEvents}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={[
          ui.control,
          styles.button,
          { backgroundColor: hovered ? colors.border : colors.subtle },
          error && {
            outlineStyle: "solid",
            outlineWidth: 1,
            outlineOffset: -1,
            outlineColor: colors.errorFg
          },
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: 0,
            outlineColor: colors.secondary
          }
        ]}
      >
        <Text
          id={`${id}-value`}
          numberOfLines={1}
          style={[
            styles.value,
            { color: current ? colors.text : colors.muted }
          ]}
        >
          {current ? (valueLabel ?? current.label) : placeholder}
        </Text>
        <ArrowDownIcon
          width={20}
          height={20}
          fill={colors.muted}
          aria-hidden
          style={open ? styles.flipped : undefined}
        />
      </Pressable>
      {open ? (
        <Listbox
          inset
          id={`${id}-list`}
          label={label}
          groups={groups}
          selected={value}
          onSelect={selected => {
            onChange(selected)
            close()
          }}
          onDismiss={close}
        />
      ) : null}
      {error ? (
        <Text id={`${id}-error`} style={[ui.hint, { color: colors.errorFg }]}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12
  },
  value: { flex: 1, fontFamily: font.regular, fontSize: 14 },
  flipped: { transform: [{ rotate: "180deg" }] }
})
