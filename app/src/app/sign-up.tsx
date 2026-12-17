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
import { Field } from "@/src/ui/field"

export default function SignUp() {
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
  const form = useAuthForm()
  const { email, password, failure } = form
  const [name, setName] = useState("")
  const [sent, setSent] = useState(false)

  const signUp = async () => {
    if (
      form.missing([
        ["name", name],
        ["email", email],
        ["password", password]
      ])
    )
      return
    form.setBusy(true)
    const { error } = await auth.signUp.email({
      name,
      email,
      password,
      callbackURL: appUrl("/")
    })
    form.setBusy(false)
    form.setFailure(error && describe(error))
    setSent(!error)
  }

  const resend = () =>
    auth.sendVerificationEmail({ email, callbackURL: appUrl("/") })

  return (
    <AuthScreen
      title={t("auth.signUp.title")}
      intro={t("auth.signUp.intro")}
      footer={{
        prompt: t("auth.signUp.haveAccount"),
        href: "/sign-in",
        label: t("auth.signIn.submit")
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
            error={form.fieldError("name")}
            autoComplete="name"
          />
          <Credentials
            form={form}
            newPassword
            submit={t("auth.signUp.submit")}
            onSubmit={() => void signUp()}
          />
        </>
      )}
    </AuthScreen>
  )
}
