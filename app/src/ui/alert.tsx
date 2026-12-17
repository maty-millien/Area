import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"
import SuccessIcon from "rn-remixicon/checkbox-circle-line"
import ErrorIcon from "rn-remixicon/error-warning-line"

import { ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"

const icons = { error: ErrorIcon, success: SuccessIcon }

export function Alert({
  tone,
  title,
  children,
  action
}: {
  tone: "error" | "success"
  title: string
  children?: ReactNode
  action?: { label: string; onPress: () => void }
}) {
  const colors = useColors()
  const Icon = icons[tone]
  const fg = colors[`${tone}Fg`]
  return (
    <View
      role="alert"
      style={[styles.alert, { backgroundColor: colors[`${tone}Bg`] }]}
    >
      <Icon width={20} height={20} fill={fg} aria-hidden />
      <View style={styles.text}>
        <Text style={[ui.label, { color: fg }]}>{title}</Text>
        {children ? (
          <Text style={[ui.body, { color: colors.text }]}>{children}</Text>
        ) : null}
      </View>
      {action ? <Button variant="secondary" {...action} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  alert: {
    borderRadius: 16,
    padding: 16,
    gap: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    flexWrap: "wrap"
  },
  text: { flex: 1, minWidth: 180, gap: 4, paddingTop: 1 }
})
