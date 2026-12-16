import { type ComponentRef, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { type Pressable, StyleSheet, View } from "react-native"

import type { ListGroup } from "../lib/listbox"
import { Button } from "./button"
import { Listbox } from "./listbox"

// Lists the values earlier steps publish, grouped by step, and gives the
// chosen {{ node.key }} to the field, which inserts it at its cursor and takes
// focus back. Typing the reference by hand works too: the picker only offers
// what the save would accept.
export function KeyPicker({
  field,
  groups,
  onPick
}: {
  field: string
  groups: readonly ListGroup[]
  onPick: (reference: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [open, setOpen] = useState(false)
  const button = useRef<ComponentRef<typeof Pressable>>(null)
  const available = groups.filter(group => group.options.length > 0)
  if (available.length === 0) return null

  return (
    <View style={styles.picker}>
      <View style={styles.start}>
        <Button
          ref={button}
          variant="secondary"
          label={t("builder.insertValue")}
          accessibleLabel={t("builder.insertValueInto", { field })}
          popup={{ kind: "listbox", expanded: open, controls: id }}
          onPress={() => setOpen(previous => !previous)}
        />
      </View>
      {open ? (
        <Listbox
          id={id}
          label={t("builder.valuesFor", { field })}
          groups={available}
          selected={null}
          onSelect={reference => {
            setOpen(false)
            onPick(reference)
          }}
          onDismiss={() => {
            setOpen(false)
            button.current?.focus()
          }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  picker: { gap: 6 },
  start: { alignItems: "flex-start" }
})
