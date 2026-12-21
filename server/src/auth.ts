import { expo } from "@better-auth/expo"
import * as authSchema from "@server/src/db/auth-schema"
import { db } from "@server/src/db/client"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { emailOTP } from "better-auth/plugins/email-otp"
import { Elysia, t } from "elysia"

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NODE_ENV } = process.env
const { BREVO_API_KEY, BREVO_EMAIL_SENDER } = process.env

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  disabledPaths: [
    "/verify-email",
    "/email-otp/send-verification-otp",
    "/email-otp/check-verification-otp",
    "/sign-in/email-otp",
    "/email-otp/request-password-reset",
    "/forget-password/email-otp",
    "/email-otp/reset-password",
    "/email-otp/request-email-change",
    "/email-otp/change-email"
  ],
  plugins: [
    expo(),
    emailOTP({
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp }) {
        if (!BREVO_API_KEY && !BREVO_EMAIL_SENDER) {
          console.log(`Confirm ${email}: ${otp}`)
          return
        }
        if (!BREVO_API_KEY || !BREVO_EMAIL_SENDER) {
          throw new Error("Email delivery is incompletely configured")
        }
        const response = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": BREVO_API_KEY,
            "content-type": "application/json"
          },
          body: JSON.stringify({
            sender: { name: "AREA", email: BREVO_EMAIL_SENDER },
            to: [{ email }],
            subject: "AREA | Code de confirmation / Verification code",
            textContent: `${otp}\n\nSaisis ce code dans AREA pour confirmer ton compte. Il expire dans 5 minutes.\n\nEnter this code in AREA to confirm your account. It expires in 5 minutes.`
          }),
          redirect: "error",
          signal: AbortSignal.timeout(10000)
        })
        if (!response.ok) throw new Error("Email delivery failed")
      }
    })
  ],
  trustedOrigins: [
    "area://",
    ...(NODE_ENV === "production" ? [] : ["http://localhost:*", "exp://**"])
  ],
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true
  },
  socialProviders:
    GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: GOOGLE_CLIENT_ID,
            clientSecret: GOOGLE_CLIENT_SECRET
          }
        }
      : {}
})

export const ErrorBody = t.Object({ message: t.String() })

export const signedIn = new Elysia({ name: "signed-in" }).macro({
  signedIn: {
    async resolve({ status, set, request: { headers } }) {
      const { headers: refreshed, response: session } =
        await auth.api.getSession({ headers, returnHeaders: true })
      set.headers["set-cookie"] = refreshed.getSetCookie()
      if (!session) return status(401, { message: "Sign in to continue" })
      return { user: session.user }
    }
  }
})
