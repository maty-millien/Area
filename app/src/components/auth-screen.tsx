import type { Href } from "expo-router"
import Head from "expo-router/head"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View
} from "react-native"

import darkLogo from "../../assets/logo-dark.webp"
import lightLogo from "../../assets/logo.webp"
import { canChangeServer } from "../api/client"
import { useServer } from "../api/server"
import { ui, useColors } from "../lib/theme"
import { AuthShowcase } from "./auth-showcase"
import { Heading } from "./heading"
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
  const { t } = useTranslation()
  const { address } = useServer()
  const wide = useWindowDimensions().width >= 960
  const logo = useColorScheme() === "dark" ? darkLogo : lightLogo
  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: colors.page }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      <ScrollView
        contentContainerStyle={styles.screen}
        keyboardShouldPersistTaps="handled"
      >
        <View role="main" style={[styles.layout, wide && styles.wide]}>
          {wide ? <AuthShowcase /> : null}
          <View style={styles.column}>
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View style={styles.heading}>
                <Image source={logo} style={styles.logo} alt="" />
                <Heading center>{title}</Heading>
                <Text style={[ui.body, styles.center, { color: colors.muted }]}>
                  {intro}
                </Text>
              </View>
              {children}
            </View>
            <View style={styles.footer}>
              <Text style={[ui.body, { color: colors.muted }]}>
                {footer.prompt}
              </Text>
              <TextLink href={footer.href} label={footer.label} />
            </View>
            {canChangeServer ? (
              <View style={styles.footer}>
                <Text style={[ui.body, { color: colors.muted }]}>
                  {t("auth.server", { address })}
                </Text>
                <TextLink href="/server" label={t("auth.changeServer")} />
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  screen: { flexGrow: 1, justifyContent: "center", padding: 18 },
  layout: { width: "100%", alignSelf: "center", alignItems: "center" },
  wide: {
    maxWidth: 1040,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 64
  },
  column: { width: "100%", maxWidth: 420, gap: 20 },
  center: { textAlign: "center" },
  heading: { gap: 8, alignItems: "center", marginBottom: 6 },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderCurve: "continuous",
    marginBottom: 8
  },
  card: { borderRadius: 24, padding: 24, gap: 14 },
  footer: {
    paddingHorizontal: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 4
  }
})
