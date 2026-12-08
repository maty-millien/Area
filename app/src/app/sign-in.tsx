import { useLocalSearchParams } from "expo-router"
import { useState } from "react"

import { appUrl, auth, describe, type Failure } from "../api/client"
import { Alert } from "../components/alert"
import { AuthScreen } from "../components/auth-screen"
import { Button } from "../components/button"
import { Field } from "../components/field"
import { GoogleSignIn } from "../components/google-sign-in"

export default function SignIn() {
  const { error } = useLocalSearchParams<{ error?: string }>()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(() =>
    error
      ? describe({
          code: error,
          message: "Google didn't sign you in. Try again."
        })
      : null
  )

  const signIn = async () => {
    const missing = !email ? "email" : !password && "password"
    if (missing)
      return setFailure({ field: missing, title: `Enter your ${missing}` })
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
      title="Sign in"
      intro="Your workflows keep running while you're away."
      footer={{
        prompt: "No account yet?",
        href: "/sign-up",
        label: "Create one"
      }}
    >
      {resent ? (
        <Alert tone="success" title="Email sent">
          Open the new link to confirm {email}, then sign in.
        </Alert>
      ) : failure && !failure.field ? (
        <Alert
          tone="error"
          title={failure.title}
          action={
            failure.resend
              ? { label: "Resend email", onPress: () => void resend() }
              : undefined
          }
        >
          {failure.body}
        </Alert>
      ) : null}
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={fieldError("email")}
        autoCapitalize="none"
        autoComplete="email"
        inputMode="email"
      />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={fieldError("password")}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={() => void signIn()}
      />
      <Button label="Sign in" onPress={() => void signIn()} busy={busy} />
      <GoogleSignIn onFailure={setFailure} />
    </AuthScreen>
  )
}
