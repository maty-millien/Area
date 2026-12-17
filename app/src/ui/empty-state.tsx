import type { ComponentType, ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"
import type { SvgProps } from "react-native-svg"

import { ui, useColors } from "@/src/lib/theme"
import { Heading } from "@/src/ui/heading"

export function EmptyState({
  icon: Icon,
  title,
  body,
  children
}: {
  icon: ComponentType<SvgProps>
  title: string
  body?: string
  children?: ReactNode
}) {
  const colors = useColors()
  return (
    <View style={[styles.empty, { backgroundColor: colors.surface }]}>
      <View
        aria-hidden
        style={[styles.icon, { backgroundColor: colors.subtle }]}
      >
        <Icon width={26} height={26} fill={colors.muted} />
      </View>
      <Heading level={2} center>
        {title}
      </Heading>
      {body ? (
        <Text style={[ui.body, styles.body, { color: colors.muted }]}>
          {body}
        </Text>
      ) : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  empty: {
    borderRadius: 18,
    paddingHorizontal: 24,
    paddingVertical: 40,
    alignItems: "center",
    gap: 10
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6
  },
  body: { textAlign: "center", maxWidth: 420 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 8
  }
})
