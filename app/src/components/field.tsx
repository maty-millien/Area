import { type ComponentRef, type Ref, useId, useState } from "react"
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps
} from "react-native"

import { font, ui, useColors } from "../lib/theme"

declare module "react-native" {
  interface TextInputProps {
    "aria-describedby"?: string
  }
}

export function Field({
  ref,
  label,
  hint,
  error,
  ...input
}: {
  ref?: Ref<ComponentRef<typeof TextInput>>
  label: string
  hint?: string
  error?: string
} & TextInputProps) {
  const colors = useColors()
  const id = useId()
  const [focused, setFocused] = useState(false)
  const described = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ")
  return (
    <View style={styles.field}>
      <Text style={[ui.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        submitBehavior="submit"
        {...(Platform.OS === "web" ? { blurOnSubmit: false } : {})}
        {...input}
        ref={ref}
        aria-label={label}
        aria-describedby={described || undefined}
        aria-invalid={!!error}
        placeholderTextColor={colors.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          ui.control,
          styles.input,
          { backgroundColor: colors.subtle, color: colors.text },
          error && {
            outlineStyle: "solid",
            outlineWidth: 1,
            outlineOffset: -1,
            outlineColor: colors.errorFg
          },
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineColor: colors.secondary
          }
        ]}
      />
      {hint ? (
        <Text id={`${id}-hint`} style={[ui.hint, { color: colors.muted }]}>
          {hint}
        </Text>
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
  input: { paddingHorizontal: 12, fontFamily: font.regular, fontSize: 14 }
})
