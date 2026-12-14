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

export default function SignUp() {
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)

  const signUp = async () => {
    const missing = !name ? "name" : !email ? "email" : !password && "password"
    if (missing)
      return setFailure({ field: missing, title: t(`auth.missing.${missing}`) })
    setBusy(true)
    const { error } = await auth.signUp.email({
      name,
      email,
      password,
      callbackURL: appUrl("/")
    })
    setBusy(false)
    setFailure(error && describe(error))
    setSent(!error)
  }

  const resend = () =>
    auth.sendVerificationEmail({ email, callbackURL: appUrl("/") })

  const fieldError = (field: Failure["field"]) =>
    failure && failure.field === field ? failure.title : undefined

  return (
    <AuthScreen
      title={t("auth.signUp.title")}
      intro={t("auth.signUp.intro")}
      footer={{
        prompt: t("auth.signUp.haveAccount"),
        href: "/sign-in",
        label: t("auth.signUp.signIn")
      }}
    >
      {sent ? (
        <Alert
          tone="success"
          title={t("auth.checkEmail")}
          action={{ label: t("auth.resend"), onPress: () => void resend() }}
        >
          {t("auth.checkEmailBody", { email })}
        </Alert>
      ) : (
        <>
          {failure && !failure.field ? (
            <Alert tone="error" title={failure.title}>
              {failure.body}
            </Alert>
          ) : null}
          <Field
            label={t("auth.name")}
            value={name}
            onChangeText={setName}
            error={fieldError("name")}
            autoComplete="name"
          />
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
            placeholder={t("auth.passwordHint")}
            secureTextEntry
            autoComplete="new-password"
            onSubmitEditing={() => void signUp()}
          />
          <Button
            label={t("auth.signUp.submit")}
            onPress={() => void signUp()}
            busy={busy}
          />
          <GoogleSignIn onFailure={setFailure} />
        </>
      )}
    </AuthScreen>
  )
}
