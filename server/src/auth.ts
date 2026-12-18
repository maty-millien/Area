import { EmailClient } from "@azure/communication-email"
import { expo } from "@better-auth/expo"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { emailOTP } from "better-auth/plugins/email-otp"
import { Elysia, t } from "elysia"

import * as authSchema from "./db/auth-schema"
import { db } from "./db/client"

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NODE_ENV } = process.env
const { AZURE_EMAIL_CONNECTION_STRING, AZURE_EMAIL_SENDER } = process.env
const emailClient =
  AZURE_EMAIL_CONNECTION_STRING && AZURE_EMAIL_SENDER
    ? new EmailClient(AZURE_EMAIL_CONNECTION_STRING)
    : null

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
        if (!emailClient || !AZURE_EMAIL_SENDER) {
          console.log(`Confirm ${email}: ${otp}`)
          return
        }
        await emailClient.beginSend(
          {
            senderAddress: AZURE_EMAIL_SENDER,
            recipients: { to: [{ address: email }] },
            content: {
              subject: "AREA | Code de confirmation / Verification code",
              plainText: `${otp}\n\nSaisis ce code dans AREA pour confirmer ton compte. Il expire dans 5 minutes.\n\nEnter this code in AREA to confirm your account. It expires in 5 minutes.`
            }
          },
          { abortSignal: AbortSignal.timeout(10000) }
        )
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
