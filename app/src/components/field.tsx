import { useState } from "react"
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps
} from "react-native"

import { font, ui, useColors } from "../lib/theme"

export function Field({
  label,
  error,
  ...input
}: { label: string; error?: string } & TextInputProps) {
  const colors = useColors()
  const [focused, setFocused] = useState(false)
  return (
    <View style={styles.field}>
      <Text style={[ui.label, { color: colors.text }]}>{label}</Text>
      <TextInput
        submitBehavior="submit"
        {...(Platform.OS === "web" ? { blurOnSubmit: false } : {})}
        {...input}
        aria-label={label}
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
      {error ? (
        <Text style={[ui.hint, { color: colors.errorFg }]}>{error}</Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: { paddingHorizontal: 12, fontFamily: font.regular, fontSize: 14 }
})
