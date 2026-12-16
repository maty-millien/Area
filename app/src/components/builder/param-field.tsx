import { type ComponentRef, useRef, useState } from "react"
import type { TextInput } from "react-native"

import { issuesAt } from "../../builder/errors"
import { insertReference, type Selection } from "../../builder/references"
import type { FieldKind } from "../../builder/schema-form"
import { scopeOf, type Target } from "../../builder/scope"
import { Field } from "../field"
import { KeyPicker } from "../key-picker"
import { focusKeys, useBuilder } from "./context"

const inputModes: Record<FieldKind, "text" | "numeric" | "decimal"> = {
  text: "text",
  integer: "numeric",
  number: "decimal",
  boolean: "text"
}

// One parameter: a field with its label, help and first problem, and for
// text, the key picker that inserts {{ node.key }} where the cursor was.
export function ParamField({
  nodeId,
  field,
  label,
  hint,
  kind,
  acceptsReferences,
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
  target: Target
  value: string
  onChange: (value: string) => void
}) {
  const { draft, catalog, text, issues, register } = useBuilder()
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  // The cursor is followed without controlling it, and set only right after
  // an insertion, so typing never fights with a controlled selection.
  const cursor = useRef<Selection>({ start: value.length, end: value.length })
  const [selection, setSelection] = useState<Selection | undefined>()
  const [issue] = issuesAt(issues, nodeId, field)
  const groups = acceptsReferences
    ? text.scopeGroups(draft, scopeOf(draft, catalog, target) ?? [])
    : []

  return (
    <>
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
        selection={selection}
        onSelectionChange={event => {
          cursor.current = event.nativeEvent.selection
          if (selection) setSelection(undefined)
        }}
        onChangeText={onChange}
      />
      {acceptsReferences ? (
        <KeyPicker
          field={label}
          groups={groups}
          onPick={reference => {
            const next = insertReference(value, cursor.current, reference)
            onChange(next.text)
            cursor.current = { start: next.cursor, end: next.cursor }
            setSelection(cursor.current)
            input.current?.focus()
          }}
        />
      ) : null}
    </>
  )
}
