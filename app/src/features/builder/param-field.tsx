import { type ComponentRef, type Ref, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, type TextInput, View } from "react-native"
import AddCircleIcon from "rn-remixicon/add-circle-line"

import { focusKeys, useBuilder } from "@/src/features/builder/context"
import { issuesAt } from "@/src/features/builder/errors"
import { Listbox } from "@/src/features/builder/listbox"
import type { ListGroup } from "@/src/features/builder/listbox-model"
import {
  insertReference,
  type Selection
} from "@/src/features/builder/references"
import type { FieldKind } from "@/src/features/builder/schema-form"
import { scopeOf, type Target } from "@/src/features/builder/scope"
import { usedValues } from "@/src/features/builder/summary"
import { ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { Field } from "@/src/ui/field"
import { ServiceIcon } from "@/src/ui/service-icon"

const inputModes: Record<FieldKind, "text" | "numeric" | "decimal"> = {
  text: "text",
  integer: "numeric",
  number: "decimal",
  boolean: "text"
}

function UsedValues({ value }: { value: string }) {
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

function ValueButton({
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
      <Text
        style={[
          ui.hint,
          { color: hovered || open ? colors.text : colors.secondary }
        ]}
      >
        {t("builder.valueButton")}
      </Text>
    </Pressable>
  )
}

function ValueList({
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

const hasValues = (groups: readonly ListGroup[]) =>
  groups.some(group => group.options.length > 0)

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
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 8
  }
})
