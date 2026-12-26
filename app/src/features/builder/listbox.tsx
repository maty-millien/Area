import {
  type ComponentRef,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from "react"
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
  type Focusable,
  type ListGroup,
  type ListOption,
  nextIndex,
  typeahead
} from "@/src/features/builder/listbox-model"
import { font, ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { ServiceIcon } from "@/src/ui/service-icon"

declare module "react-native" {
  interface ViewProps {
    "aria-controls"?: string
    "aria-describedby"?: string
    "aria-invalid"?: boolean
    "aria-haspopup"?: "listbox" | "menu" | "dialog" | boolean
  }
}

type OptionRef = ComponentRef<typeof Pressable>

const webRoles = new Set(["listbox"])
const isWebRole = (role: string): role is Role =>
  Platform.OS === "web" && webRoles.has(role)
const roleFor = (web: string, native: Role) => (isWebRole(web) ? web : native)
const listboxRole = roleFor("listbox", "list")

function Option({
  ref,
  option,
  selected,
  active,
  inset,
  onPress,
  onFocus,
  onKeyDown
}: {
  ref: (element: OptionRef | null) => void
  option: ListOption
  selected: boolean
  inset: boolean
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
      tabIndex={active ? 0 : -1}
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
        option.icon ? styles.rich : undefined,
        (hovered || selected) && {
          backgroundColor: inset ? colors.border : colors.subtle
        },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: -2,
          outlineColor: colors.secondary
        }
      ]}
    >
      {option.icon ? <ServiceIcon service={option.icon} size={32} /> : null}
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
  ref,
  id,
  label,
  errorId,
  groups,
  selected,
  onSelect,
  onDismiss,
  autoFocus = true,
  inset = false,
  layout = "list"
}: {
  ref?: Ref<Focusable>
  id: string
  label: string
  errorId?: string
  groups: readonly ListGroup[]
  selected: string | null
  onSelect: (value: string) => void
  onDismiss?: () => void
  autoFocus?: boolean
  inset?: boolean
  layout?: "list" | "grid"
}) {
  const colors = useColors()
  const options = groups.flatMap(group => group.options)
  const start = Math.max(
    0,
    options.findIndex(option => option.value === selected)
  )
  const [active, setActive] = useState(start)
  const refs = useRef<(OptionRef | null)[]>([])
  useImperativeHandle(
    ref,
    () => ({ focus: () => refs.current[active]?.focus() }),
    [active]
  )

  useEffect(() => {
    if (autoFocus) refs.current[start]?.focus()
  }, [start, autoFocus])

  const onKeyDown = (index: number) => (event: KeyDownEvent) => {
    const { key } = event.nativeEvent
    const option = options[index]
    if (key === " " && option) {
      event.preventDefault()
      onSelect(option.value)
      return
    }
    if ((key === "Escape" || key === "Tab") && onDismiss) {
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
      aria-describedby={errorId}
      aria-invalid={errorId ? true : undefined}
      style={[
        styles.list,
        layout === "grid" && styles.grid,
        { backgroundColor: inset ? colors.page : colors.surface }
      ]}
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
              inset={inset}
              onPress={() => onSelect(option.value)}
              onFocus={() => setActive(index)}
              onKeyDown={onKeyDown(index)}
            />
          )
        })
        const style = [styles.group, layout === "grid" && styles.column]
        return group.label ? (
          <View
            key={headingId}
            role="group"
            aria-labelledby={headingId}
            style={style}
          >
            <View style={styles.heading}>
              {group.icon ? (
                <ServiceIcon service={group.icon} size={20} />
              ) : null}
              <Text
                id={headingId}
                style={[ui.hint, styles.headingText, { color: colors.muted }]}
              >
                {group.label}
              </Text>
            </View>
            {items}
          </View>
        ) : (
          <View key={headingId} style={style}>
            {items}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  list: { borderRadius: 12, padding: 6, gap: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", padding: 0, gap: 14 },
  group: { gap: 2 },
  column: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 2
  },
  headingText: { flexShrink: 1 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10
  },
  rich: { gap: 12, paddingVertical: 8 },
  text: { flex: 1, gap: 2 },
  detail: { fontFamily: font.regular, fontSize: 12, lineHeight: 16 }
})
