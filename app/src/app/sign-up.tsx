import { useState } from "react"

import { appUrl, auth, describe, type Failure } from "../api/client"
import { Alert } from "../components/alert"
import { AuthScreen } from "../components/auth-screen"
import { Button } from "../components/button"
import { Field } from "../components/field"
import { GoogleSignIn } from "../components/google-sign-in"

export default function SignUp() {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)

  const signUp = async () => {
    const missing = !name ? "name" : !email ? "email" : !password && "password"
    if (missing)
      return setFailure({ field: missing, title: `Enter your ${missing}` })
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
      title="Create an account"
      intro="Connect the services you use and let AREA do the repetitive work."
      footer={{
        prompt: "Already have an account?",
        href: "/sign-in",
        label: "Sign in"
      }}
    >
      {sent ? (
        <Alert
          tone="success"
          title="Check your email"
          action={{ label: "Resend email", onPress: () => void resend() }}
        >
          We sent a link to {email}. Open it to confirm your account.
        </Alert>
      ) : (
        <>
          {failure && !failure.field ? (
            <Alert tone="error" title={failure.title}>
              {failure.body}
            </Alert>
          ) : null}
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            error={fieldError("name")}
            autoComplete="name"
          />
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
            placeholder="At least 8 characters"
            secureTextEntry
            autoComplete="new-password"
            onSubmitEditing={() => void signUp()}
          />
          <Button
            label="Create account"
            onPress={() => void signUp()}
            busy={busy}
          />
          <GoogleSignIn onFailure={setFailure} />
        </>
      )}
    </AuthScreen>
  )
}
