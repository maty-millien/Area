import { type ComponentRef, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type Pressable,
  StyleSheet,
  Text,
  type TextInput,
  View
} from "react-native"

import { issuesAt } from "../../builder/errors"
import { insertReference, type Selection } from "../../builder/references"
import type { FieldKind } from "../../builder/schema-form"
import { scopeOf, type Target } from "../../builder/scope"
import { usedValues } from "../../builder/summary"
import { ui, useColors } from "../../lib/theme"
import { Field } from "../field"
import { hasValues, ValueButton, ValueList } from "../key-picker"
import { ServiceIcon } from "../service-icon"
import { focusKeys, useBuilder } from "./context"

const inputModes: Record<FieldKind, "text" | "numeric" | "decimal"> = {
  text: "text",
  integer: "numeric",
  number: "decimal",
  boolean: "text"
}

export function UsedValues({ value }: { value: string }) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, text } = useBuilder()
  const used = usedValues(value).flatMap(({ node, key }) => {
    const name = text.referenceName(draft, node, key)
    return name
      ? [{ id: `${node}.${key}`, name, service: text.nodeService(draft, node) }]
      : []
  })
  if (used.length === 0) return null
  return (
    <View style={styles.used}>
      <Text style={[ui.hint, { color: colors.muted }]}>
        {t("builder.uses")}
      </Text>
      {used.map(item => (
        <View
          key={item.id}
          style={[styles.chip, { backgroundColor: colors.subtle }]}
        >
          <ServiceIcon service={item.service} size={18} />
          <Text style={[ui.hint, { color: colors.text }]}>{item.name}</Text>
        </View>
      ))}
    </View>
  )
}

// One parameter: a field with its label, help and first problem, and for
// text, the value button that inserts {{ node.key }} where the cursor was,
// with the values it already uses named under it.
export function ParamField({
  nodeId,
  field,
  label,
  hint,
  kind,
  acceptsReferences,
  multiline = false,
  target,
  value,
  onChange
}: {
  nodeId: string
  field: string
  label: string
  hint?: string
  kind: FieldKind
  acceptsReferences: boolean
  multiline?: boolean
  target: Target
  value: string
  onChange: (value: string) => void
}) {
  const { draft, catalog, text, issues, register } = useBuilder()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const button = useRef<ComponentRef<typeof Pressable>>(null)
  // The cursor is followed without controlling it, and set only right after
  // an insertion, so typing never fights with a controlled selection.
  const cursor = useRef<Selection>({ start: value.length, end: value.length })
  const [selection, setSelection] = useState<Selection | undefined>()
  const [issue] = issuesAt(issues, nodeId, field)
  const groups = acceptsReferences
    ? text.scopeGroups(draft, scopeOf(draft, catalog, target) ?? [])
    : []
  const offer = hasValues(groups)

  return (
    <Field
      ref={element => {
        input.current = element
        register(focusKeys.field(nodeId, field))(element)
      }}
      label={label}
      hint={hint}
      error={issue ? text.issueMessage(issue) : undefined}
      value={value}
      inputMode={inputModes[kind]}
      autoCapitalize="none"
      autoCorrect={false}
      multiline={multiline}
      selection={selection}
      onSelectionChange={event => {
        cursor.current = event.nativeEvent.selection
        if (selection) setSelection(undefined)
      }}
      onChangeText={onChange}
      accessory={
        offer ? (
          <ValueButton
            ref={button}
            field={label}
            open={open}
            controls={listId}
            onPress={() => setOpen(previous => !previous)}
          />
        ) : undefined
      }
      below={
        <>
          {open && offer ? (
            <ValueList
              id={listId}
              field={label}
              groups={groups.filter(group => group.options.length > 0)}
              onPick={reference => {
                setOpen(false)
                const next = insertReference(value, cursor.current, reference)
                onChange(next.text)
                cursor.current = { start: next.cursor, end: next.cursor }
                setSelection(cursor.current)
                input.current?.focus()
              }}
              onDismiss={() => {
                setOpen(false)
                button.current?.focus()
              }}
            />
          ) : null}
          {acceptsReferences ? <UsedValues value={value} /> : null}
        </>
      }
    />
  )
}

const styles = StyleSheet.create({
  used: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 4,
    paddingRight: 8,
    paddingVertical: 3,
    borderRadius: 8
  }
})
