import { Elysia, t } from "elysia"

import { ErrorBody } from "../errors"
import { decodeState, exchangeCode } from "./oauth"
import { isProvider } from "./providers"
import { saveTokens } from "./store"

const back = (callbackURL: string, query: Record<string, string>) => {
  const url = new URL(callbackURL)
  for (const [key, value] of Object.entries(query))
    url.searchParams.set(key, value)
  return url.toString()
}

export const oauth = new Elysia({ prefix: "/oauth" }).get(
  "/:provider/callback",
  async ({ params, query, redirect, status }) => {
    const state = query.state ? decodeState(query.state) : undefined
    if (
      !state ||
      !isProvider(params.provider) ||
      state.provider !== params.provider
    )
      return status(400, { message: "This connection link expired, try again" })
    if (query.error || !query.code)
      return redirect(
        back(state.callbackURL, { error: query.error ?? "missing_code" })
      )
    try {
      const tokens = await exchangeCode(state.provider, query.code)
      await saveTokens(state.userId, state.provider, tokens)
    } catch (error) {
      console.error(error)
      return redirect(back(state.callbackURL, { error: "exchange_failed" }))
    }
    return redirect(back(state.callbackURL, { connected: state.serviceId }))
  },
  {
    params: t.Object({ provider: t.String() }),
    query: t.Object({
      code: t.Optional(t.String()),
      state: t.Optional(t.String()),
      error: t.Optional(t.String())
    }),
    response: { 400: ErrorBody },
    detail: {
      tags: ["Services"],
      summary: "Provider redirect after consent",
      description:
        "Stores the encrypted tokens and sends the user back to the callback URL given when connecting."
    }
  }
)
