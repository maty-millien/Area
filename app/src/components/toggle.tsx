import { Switch } from "react-native"

import { useColors } from "../lib/theme"

declare module "react-native" {
  interface SwitchProps {
    activeThumbColor?: string
  }
}

export function Toggle({
  label,
  value,
  onChange,
  disabled = false
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  const colors = useColors()
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ false: colors.muted, true: colors.accent }}
      thumbColor={colors.text}
      activeThumbColor={colors.text}
      ios_backgroundColor={colors.muted}
    />
  )
}
