import { type Href, Link } from "expo-router"
import { Head } from "expo-router/head"
import { type ComponentRef, type ReactNode, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type TextInput,
  useColorScheme,
  useWindowDimensions,
  View
} from "react-native"

import darkLogo from "@/assets/logo-dark.webp"
import lightLogo from "@/assets/logo.webp"
import { canChangeServer } from "@/src/api/client"
import { useServer } from "@/src/api/server"
import type { Failure } from "@/src/features/auth/failures"
import { GoogleSignIn } from "@/src/features/auth/google-sign-in"
import { AuthShowcase } from "@/src/features/auth/showcase"
import { ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { Alert } from "@/src/ui/alert"
import { Button } from "@/src/ui/button"
import { Field } from "@/src/ui/field"
import { Heading } from "@/src/ui/heading"
import { LanguagePicker } from "@/src/ui/language-picker"

export function AuthScreen({
  title,
  intro,
  failure,
  mode,
  children
}: {
  title: string
  intro: string
  failure?: Failure | null
  mode?: "signIn" | "signUp"
  children: ReactNode
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const { address } = useServer()
  const footer =
    mode === "signIn"
      ? {
          prompt: t("auth.signIn.noAccount"),
          href: "/sign-up" as const,
          label: t("auth.signIn.createOne")
        }
      : mode === "signUp"
        ? {
            prompt: t("auth.signUp.haveAccount"),
            href: "/sign-in" as const,
            label: t("auth.signIn.submit")
          }
        : null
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
            <View style={styles.language}>
              <LanguagePicker />
            </View>
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <View style={styles.heading}>
                <Image source={logo} style={styles.logo} alt="" />
                <Heading center>{title}</Heading>
                <Text style={[ui.body, styles.center, { color: colors.muted }]}>
                  {intro}
                </Text>
              </View>
              {failure && !failure.field ? (
                <Alert tone="error" title={t(failure.title)}>
                  {failure.body ? t(failure.body) : null}
                </Alert>
              ) : null}
              {children}
            </View>
            {footer ? (
              <View style={styles.footer}>
                <Text style={[ui.body, { color: colors.muted }]}>
                  {footer.prompt}
                </Text>
                <TextLink href={footer.href} label={footer.label} />
              </View>
            ) : null}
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

type FieldName = NonNullable<Failure["field"]>

export const useAuthForm = (initial: Failure | null = null) => {
  const { t } = useTranslation()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [failure, showFailure] = useState(initial)
  const [inputs] = useState(
    () => new Map<FieldName, ComponentRef<typeof TextInput>>()
  )
  const setFailure = (next: Failure | null) => {
    showFailure(next)
    if (next?.field) inputs.get(next.field)?.focus()
  }
  return {
    email,
    setEmail,
    password,
    setPassword,
    busy,
    setBusy,
    failure,
    setFailure,
    field:
      (name: FieldName) => (input: ComponentRef<typeof TextInput> | null) => {
        if (input) inputs.set(name, input)
        else inputs.delete(name)
      },
    fieldError: (field: FieldName) =>
      failure?.field === field ? t(failure.title) : undefined,
    missing: (values: [FieldName, string][]) => {
      const field = values.find(([, value]) => !value)?.[0]
      if (field) setFailure({ field, title: `auth.missing.${field}` })
      return Boolean(field)
    }
  }
}

export function Credentials({
  form,
  newPassword = false,
  submit,
  onSubmit
}: {
  form: ReturnType<typeof useAuthForm>
  newPassword?: boolean
  submit: string
  onSubmit: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <Field
        ref={form.field("email")}
        label={t("auth.email")}
        value={form.email}
        onChangeText={form.setEmail}
        error={form.fieldError("email")}
        autoCapitalize="none"
        autoComplete="email"
        inputMode="email"
      />
      <Field
        ref={form.field("password")}
        label={t("auth.password")}
        value={form.password}
        onChangeText={form.setPassword}
        error={form.fieldError("password")}
        placeholder={newPassword ? t("auth.passwordHint") : undefined}
        secureTextEntry
        autoComplete={newPassword ? "new-password" : "current-password"}
        onSubmitEditing={onSubmit}
      />
      <Button label={submit} onPress={onSubmit} busy={form.busy} />
      <GoogleSignIn onFailure={form.setFailure} />
    </>
  )
}

function TextLink({ href, label }: { href: Href; label: string }) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Link href={href} asChild>
      <Pressable
        hitSlop={14}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        {...focusEvents}
        style={StyleSheet.flatten([
          styles.target,
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineColor: colors.secondary
          }
        ])}
      >
        <Text
          style={[
            ui.label,
            styles.link,
            { color: hovered ? colors.text : colors.secondary }
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Link>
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
  language: { flexDirection: "row", justifyContent: "center" },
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
  },
  target: { borderRadius: 4, outlineOffset: 2 },
  link: { textDecorationLine: "underline" }
})
