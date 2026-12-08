import { Elysia } from "elysia"

import { auth } from "./auth"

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
