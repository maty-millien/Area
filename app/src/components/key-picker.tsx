import { type ComponentRef, type Ref, useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text } from "react-native"
import AddCircleIcon from "rn-remixicon/add-circle-line"

import type { ListGroup } from "../lib/listbox"
import { ui, useColors, useKeyboardFocus } from "../lib/theme"
import { Listbox } from "./listbox"

// Lists the values earlier steps publish, grouped by step, and gives the
// chosen {{ node.key }} to the field, which inserts it at its cursor and takes
// focus back. Typing the reference by hand works too: the picker only offers
// what the save would accept. The button sits on the field's label row and
// the list opens right under the field.
export function ValueButton({
  ref,
  field,
  open,
  controls,
  onPress
}: {
  ref?: Ref<ComponentRef<typeof Pressable>>
  field: string
  open: boolean
  controls: string
  onPress: () => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={t("builder.valueInto", { field })}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      hitSlop={8}
      onPress={onPress}
      {...focusEvents}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.button,
        { backgroundColor: hovered || open ? colors.subtle : "transparent" },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <AddCircleIcon
        width={16}
        height={16}
        fill={colors.secondary}
        aria-hidden
      />
      <Text style={[ui.hint, { color: colors.secondary }]}>
        {t("builder.valueButton")}
      </Text>
    </Pressable>
  )
}

export function ValueList({
  id,
  field,
  groups,
  onPick,
  onDismiss
}: {
  id: string
  field: string
  groups: readonly ListGroup[]
  onPick: (reference: string) => void
  onDismiss: () => void
}) {
  const { t } = useTranslation()
  return (
    <Listbox
      inset
      id={id}
      label={t("builder.valuesFor", { field })}
      groups={groups}
      selected={null}
      onSelect={onPick}
      onDismiss={onDismiss}
    />
  )
}

export const hasValues = (groups: readonly ListGroup[]) =>
  groups.some(group => group.options.length > 0)

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 8
  }
})
