import { useLocalSearchParams } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { type Failure, useDescribeFailure } from "../api/auth-failures"
import { appUrl } from "../api/client"
import { useAuth } from "../api/server"
import { Alert } from "../components/alert"
import { AuthScreen } from "../components/auth-screen"
import { Button } from "../components/button"
import { Field } from "../components/field"
import { GoogleSignIn } from "../components/google-sign-in"

export default function SignIn() {
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
  const { error } = useLocalSearchParams<{ error?: string }>()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(() =>
    error ? describe({ code: error, message: t("auth.googleCancelled") }) : null
  )

  const signIn = async () => {
    const missing = !email ? "email" : !password && "password"
    if (missing)
      return setFailure({ field: missing, title: t(`auth.missing.${missing}`) })
    setBusy(true)
    setResent(false)
    const result = await auth.signIn.email({ email, password })
    setBusy(false)
    setFailure(result.error && describe(result.error))
  }

  const resend = async () => {
    await auth.sendVerificationEmail({ email, callbackURL: appUrl("/") })
    setResent(true)
  }

  const fieldError = (field: Failure["field"]) =>
    failure && failure.field === field ? failure.title : undefined

  return (
    <AuthScreen
      title={t("auth.signIn.title")}
      intro={t("auth.signIn.intro")}
      footer={{
        prompt: t("auth.signIn.noAccount"),
        href: "/sign-up",
        label: t("auth.signIn.createOne")
      }}
    >
      {resent ? (
        <Alert tone="success" title={t("auth.emailSent")}>
          {t("auth.emailSentBody", { email })}
        </Alert>
      ) : failure && !failure.field ? (
        <Alert
          tone="error"
          title={failure.title}
          action={
            failure.resend
              ? { label: t("auth.resend"), onPress: () => void resend() }
              : undefined
          }
        >
          {failure.body}
        </Alert>
      ) : null}
      <Field
        label={t("auth.email")}
        value={email}
        onChangeText={setEmail}
        error={fieldError("email")}
        autoCapitalize="none"
        autoComplete="email"
        inputMode="email"
      />
      <Field
        label={t("auth.password")}
        value={password}
        onChangeText={setPassword}
        error={fieldError("password")}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={() => void signIn()}
      />
      <Button
        label={t("auth.signIn.submit")}
        onPress={() => void signIn()}
        busy={busy}
      />
      <GoogleSignIn onFailure={setFailure} />
    </AuthScreen>
  )
}
