import { useState } from "react"
import { useTranslation } from "react-i18next"

import { useAuth } from "@/src/api/server"
import {
  AuthScreen,
  Credentials,
  useAuthForm
} from "@/src/features/auth/auth-screen"
import { useEmailConfirmation } from "@/src/features/auth/confirm-email"
import { useDescribeFailure } from "@/src/features/auth/failures"
import { Field } from "@/src/ui/field"

export default function SignUp() {
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
  const form = useAuthForm()
  const { email, password, failure } = form
  const [name, setName] = useState("")
  const confirmation = useEmailConfirmation()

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
      password
    })
    form.setBusy(false)
    form.setFailure(error && describe(error))
    if (!error) confirmation.confirm(email)
  }

  if (confirmation.screen) return confirmation.screen

  return (
    <AuthScreen
      title={t("auth.signUp.title")}
      intro={t("auth.signUp.intro")}
      failure={failure}
      mode="signUp"
    >
      <Field
        ref={form.field("name")}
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
    </AuthScreen>
  )
}
