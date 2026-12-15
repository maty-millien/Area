import { type ComponentRef, useEffect, useRef, useState } from "react"
import {
  type KeyDownEvent,
  Platform,
  Pressable,
  type Role,
  StyleSheet,
  Text,
  View
} from "react-native"
import CheckIcon from "rn-remixicon/check-line"

import {
  type ListGroup,
  type ListOption,
  nextIndex,
  typeahead
} from "../lib/listbox"
import { font, ui, useColors, useKeyboardFocus } from "../lib/theme"

declare module "react-native" {
  interface ViewProps {
    "aria-controls"?: string
    "aria-haspopup"?: "listbox" | "menu" | "dialog" | boolean
  }
}

type OptionRef = ComponentRef<typeof Pressable>

// React Native's Role type has "option" but not "listbox", which
// react-native-web renders as is. The builder is web only, so the list keeps
// the role a screen reader expects for it.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const listboxRole = "listbox" as unknown as Role

// An inline list of options, opened under the control that shows it. Focus
// moves into the list and only one option is a tab stop (roving focus), so Tab
// leaves the list in one press. The roving tabIndex is web only: on Android a
// tabIndex of -1 hides the element from TalkBack.
function Option({
  ref,
  option,
  selected,
  active,
  onPress,
  onFocus,
  onKeyDown
}: {
  ref: (element: OptionRef | null) => void
  option: ListOption
  selected: boolean
  active: boolean
  onPress: () => void
  onFocus: () => void
  onKeyDown: (event: KeyDownEvent) => void
}) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Pressable
      ref={ref}
      role="option"
      aria-selected={selected}
      tabIndex={Platform.OS === "web" && !active ? -1 : 0}
      onPress={onPress}
      onKeyDown={onKeyDown}
      {...focusEvents}
      onFocus={() => {
        focusEvents.onFocus()
        onFocus()
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.option,
        (hovered || selected) && { backgroundColor: colors.subtle },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: -2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <View style={styles.text}>
        <Text style={[ui.label, { color: colors.text }]}>{option.label}</Text>
        {option.detail ? (
          <Text style={[styles.detail, { color: colors.muted }]}>
            {option.detail}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <CheckIcon width={18} height={18} fill={colors.accent} aria-hidden />
      ) : null}
    </Pressable>
  )
}

export function Listbox({
  id,
  label,
  groups,
  selected,
  onSelect,
  onDismiss
}: {
  id: string
  label: string
  groups: readonly ListGroup[]
  selected: string | null
  onSelect: (value: string) => void
  // Escape or Tab: the caller closes the list and gives focus back.
  onDismiss: () => void
}) {
  const colors = useColors()
  const options = groups.flatMap(group => group.options)
  const start = Math.max(
    0,
    options.findIndex(option => option.value === selected)
  )
  const [active, setActive] = useState(start)
  const refs = useRef<(OptionRef | null)[]>([])

  useEffect(() => {
    refs.current[start]?.focus()
  }, [start])

  const onKeyDown = (index: number) => (event: KeyDownEvent) => {
    const { key } = event.nativeEvent
    const option = options[index]
    // react-native-web only presses buttons with Space, so options handle it.
    if (key === " " && option) {
      event.preventDefault()
      onSelect(option.value)
      return
    }
    if (key === "Escape" || key === "Tab") {
      event.preventDefault()
      onDismiss()
      return
    }
    const next =
      nextIndex(key, index, options.length) ??
      typeahead(
        options.map(candidate => candidate.label),
        index,
        key
      )
    if (next === null) return
    event.preventDefault()
    setActive(next)
    refs.current[next]?.focus()
  }

  const sections = groups.map((group, groupIndex) => ({
    group,
    first: groups
      .slice(0, groupIndex)
      .reduce((count, previous) => count + previous.options.length, 0)
  }))

  return (
    <View
      id={id}
      role={listboxRole}
      aria-label={label}
      style={[styles.list, { backgroundColor: colors.surface }]}
    >
      {sections.map(({ group, first }, groupIndex) => {
        const headingId = `${id}-group-${groupIndex}`
        const items = group.options.map((option, optionIndex) => {
          const index = first + optionIndex
          return (
            <Option
              key={option.value}
              ref={element => {
                refs.current[index] = element
              }}
              option={option}
              selected={option.value === selected}
              active={index === active}
              onPress={() => onSelect(option.value)}
              onFocus={() => setActive(index)}
              onKeyDown={onKeyDown(index)}
            />
          )
        })
        return group.label ? (
          <View
            key={headingId}
            role="group"
            aria-labelledby={headingId}
            style={styles.group}
          >
            <Text id={headingId} style={[ui.hint, { color: colors.muted }]}>
              {group.label}
            </Text>
            {items}
          </View>
        ) : (
          <View key={headingId} style={styles.group}>
            {items}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { borderRadius: 12, padding: 6, gap: 10 },
  group: { gap: 2 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10
  },
  text: { flex: 1, gap: 2 },
  detail: { fontFamily: font.regular, fontSize: 12 }
})
