import type { ParseKeys } from "i18next"
import { type ComponentRef, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import type { TextInput } from "react-native"

import { useAuth } from "@/src/api/server"
import { AuthScreen } from "@/src/features/auth/auth-screen"
import { Alert } from "@/src/ui/alert"
import { Button } from "@/src/ui/button"
import { Field } from "@/src/ui/field"

export function useEmailConfirmation() {
  const [email, setEmail] = useState("")
  return {
    confirm: setEmail,
    screen: email ? (
      <ConfirmEmail email={email} onBack={() => setEmail("")} />
    ) : null
  }
}

function ConfirmEmail({
  email,
  onBack
}: {
  email: string
  onBack: () => void
}) {
  const { t } = useTranslation()
  const auth = useAuth()
  const [otp, setOtp] = useState("")
  const [busy, setBusy] = useState<"verify" | "resend" | null>(null)
  const [error, setError] = useState<ParseKeys | null>(null)
  const [resent, setResent] = useState(false)
  const field = useRef<ComponentRef<typeof TextInput>>(null)

  const submit = async (action: "verify" | "resend") => {
    if (busy || (action === "verify" && otp.length !== 6)) return
    setBusy(action)
    setError(null)
    setResent(false)
    try {
      const result =
        action === "verify"
          ? await auth.emailOtp.verifyEmail({ email, otp })
          : await auth.sendVerificationEmail({ email })
      if (result.error) {
        const { status, code } = result.error
        if (status === 429) setError("auth.slowDown")
        else if (
          code === "INVALID_OTP" ||
          code === "OTP_EXPIRED" ||
          code === "TOO_MANY_ATTEMPTS"
        )
          setError("auth.invalidCode")
        else setError("auth.failure.unknownBody")
        field.current?.focus()
      } else if (action === "resend") {
        setOtp("")
        setResent(true)
      }
    } catch {
      setError("auth.failure.unknownBody")
    } finally {
      setBusy(null)
    }
  }

  return (
    <AuthScreen
      title={t("auth.checkEmail")}
      intro={t("auth.checkEmailBody", { email })}
    >
      {resent ? <Alert tone="success" title={t("auth.emailSent")} /> : null}
      {error ? <Alert tone="error" title={t(error)} /> : null}
      <Field
        ref={field}
        label={t("auth.code")}
        inputMode="numeric"
        autoComplete="one-time-code"
        value={otp}
        onChangeText={value => setOtp(value.replace(/\D/g, "").slice(0, 6))}
        onSubmitEditing={() => void submit("verify")}
      />
      <Button
        label={t("auth.verify")}
        busy={busy === "verify"}
        disabled={otp.length !== 6 || !!busy}
        onPress={() => void submit("verify")}
      />
      <Button
        label={t("auth.resend")}
        variant="secondary"
        busy={busy === "resend"}
        disabled={!!busy}
        onPress={() => void submit("resend")}
      />
      <Button
        label={t("auth.back")}
        variant="ghost"
        disabled={!!busy}
        onPress={onBack}
      />
    </AuthScreen>
  )
}
