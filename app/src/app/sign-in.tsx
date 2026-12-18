import { useLocalSearchParams } from "expo-router"
import { useTranslation } from "react-i18next"

import { useAuth } from "@/src/api/server"
import {
  AuthScreen,
  Credentials,
  useAuthForm
} from "@/src/features/auth/auth-screen"
import { useEmailConfirmation } from "@/src/features/auth/confirm-email"
import { useDescribeFailure } from "@/src/features/auth/failures"

export default function SignIn() {
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
  const { error } = useLocalSearchParams<{ error?: string }>()
  const form = useAuthForm(
    error ? describe({ code: error, message: t("auth.googleCancelled") }) : null
  )
  const { email, password, failure } = form
  const confirmation = useEmailConfirmation()

  const signIn = async () => {
    if (
      form.missing([
        ["email", email],
        ["password", password]
      ])
    )
      return
    form.setBusy(true)
    const result = await auth.signIn.email({ email, password })
    form.setBusy(false)
    if (result.error?.code === "EMAIL_NOT_VERIFIED") {
      form.setFailure(null)
      confirmation.confirm(email)
      return
    }
    form.setFailure(result.error && describe(result.error))
  }

  if (confirmation.screen) return confirmation.screen

  return (
    <AuthScreen
      title={t("auth.signIn.title")}
      intro={t("auth.signIn.intro")}
      failure={failure}
      mode="signIn"
    >
      <Credentials
        form={form}
        submit={t("auth.signIn.submit")}
        onSubmit={() => void signIn()}
      />
    </AuthScreen>
  )
}
