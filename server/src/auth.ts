import { expo } from "@better-auth/expo"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { Elysia, t } from "elysia"

import * as authSchema from "./db/auth-schema"
import { db } from "./db/client"

const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, NODE_ENV } = process.env

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  plugins: [expo()],
  trustedOrigins: [
    "area://",
    ...(NODE_ENV === "production" ? [] : ["http://localhost:*", "exp://**"])
  ],
  emailAndPassword: { enabled: true, requireEmailVerification: true },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      console.log(`Confirm ${user.email}: ${url}`)
    }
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
