import { useLocalSearchParams } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { appUrl } from "@/src/api/client"
import { useAuth } from "@/src/api/server"
import {
  AuthScreen,
  Credentials,
  useAuthForm
} from "@/src/features/auth/auth-screen"
import { useDescribeFailure } from "@/src/features/auth/failures"
import { Alert } from "@/src/ui/alert"

export default function SignIn() {
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
  const { error } = useLocalSearchParams<{ error?: string }>()
  const form = useAuthForm(
    error ? describe({ code: error, message: t("auth.googleCancelled") }) : null
  )
  const { email, password, failure } = form
  const [resent, setResent] = useState(false)

  const signIn = async () => {
    if (
      form.missing([
        ["email", email],
        ["password", password]
      ])
    )
      return
    form.setBusy(true)
    setResent(false)
    const result = await auth.signIn.email({ email, password })
    form.setBusy(false)
    form.setFailure(result.error && describe(result.error))
  }

  const resend = async () => {
    await auth.sendVerificationEmail({ email, callbackURL: appUrl("/") })
    setResent(true)
  }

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
      <Credentials
        form={form}
        submit={t("auth.signIn.submit")}
        onSubmit={() => void signIn()}
      />
    </AuthScreen>
  )
}
