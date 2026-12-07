import { Elysia } from "elysia"

import { auth } from "./auth"

export const signedIn = new Elysia({ name: "signed-in" }).macro({
  signedIn: {
    async resolve({ status, request: { headers } }) {
      const session = await auth.api.getSession({ headers })
      if (!session) return status(401, { message: "Sign in to continue" })
      return { user: session.user }
    }
  }
})
