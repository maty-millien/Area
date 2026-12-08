import type { Href } from "expo-router"
import type { ReactNode } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native"

import { ui, useColors } from "../lib/theme"
import { Logo } from "./logo"
import { TextLink } from "./text-link"

export function AuthScreen({
  title,
  intro,
  footer,
  children
}: {
  title: string
  intro: string
  footer: { prompt: string; href: Href; label: string }
  children: ReactNode
}) {
  const colors = useColors()
  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: colors.page }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.column}>
          <View style={styles.centered}>
            <Logo />
          </View>
          <View style={styles.heading}>
            <Text
              accessibilityRole="header"
              style={[ui.title, styles.center, { color: colors.text }]}
            >
              {title}
            </Text>
            <Text style={[ui.body, styles.center, { color: colors.muted }]}>
              {intro}
            </Text>
          </View>
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            {children}
          </View>
          <View style={styles.footer}>
            <Text style={[ui.body, { color: colors.muted }]}>
              {footer.prompt}
            </Text>
            <TextLink href={footer.href} label={footer.label} />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flexGrow: 1, justifyContent: "center", padding: 24 },
  column: { width: "100%", maxWidth: 400, alignSelf: "center", gap: 24 },
  centered: { alignItems: "center", marginBottom: 16 },
  center: { textAlign: "center" },
  heading: { gap: 6, paddingHorizontal: 18 },
  card: { borderRadius: 18, padding: 18, gap: 14 },
  footer: {
    paddingHorizontal: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 4
  }
})
