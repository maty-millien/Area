import {
  type ComponentRef,
  type ReactNode,
  type Ref,
  useId,
  useState
} from "react"
import {
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps
} from "react-native"

import { font, ui, useColors } from "@/src/lib/theme"

declare module "react-native" {
  interface TextInputProps {
    "aria-describedby"?: string
  }
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  const colors = useColors()
  return error ? (
    <Text id={`${id}-error`} style={[ui.hint, { color: colors.errorFg }]}>
      {error}
    </Text>
  ) : null
}

export function Field({
  ref,
  label,
  hint,
  error,
  accessory,
  below,
  ...input
}: {
  ref?: Ref<ComponentRef<typeof TextInput>>
  label: string
  hint?: string
  error?: string
  accessory?: ReactNode
  below?: ReactNode
} & TextInputProps) {
  const colors = useColors()
  const id = useId()
  const [focused, setFocused] = useState(false)
  const described = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ")
  return (
    <View style={styles.field}>
      {accessory ? (
        <View style={styles.top}>
          <Text style={[ui.label, styles.label, { color: colors.text }]}>
            {label}
          </Text>
          {accessory}
        </View>
      ) : (
        <Text style={[ui.label, { color: colors.text }]}>{label}</Text>
      )}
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
          input.multiline && styles.multiline,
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
      {below}
      {hint ? (
        <Text id={`${id}-hint`} style={[ui.hint, { color: colors.muted }]}>
          {hint}
        </Text>
      ) : null}
      <FieldError id={id} error={error} />
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 28
  },
  label: { flexShrink: 1 },
  input: { paddingHorizontal: 12, fontFamily: font.regular, fontSize: 14 },
  multiline: {
    height: "auto",
    minHeight: 76,
    paddingVertical: 9,
    lineHeight: 20,
    textAlignVertical: "top"
  }
})
