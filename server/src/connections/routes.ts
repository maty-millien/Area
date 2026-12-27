import { ErrorBody } from "@server/src/auth"
import { decodeState, exchangeCode } from "@server/src/connections/oauth"
import { isProvider, type ProviderId } from "@server/src/connections/providers"
import { saveTokens } from "@server/src/connections/store"
import { db } from "@server/src/db/client"
import { workflows } from "@server/src/db/schema"
import { registry } from "@server/src/services/registry"
import { and, eq, inArray, sql } from "drizzle-orm"
import { Elysia, t } from "elysia"

const back = (callbackURL: string, query: Record<string, string>) => {
  const url = new URL(callbackURL)
  for (const [key, value] of Object.entries(query))
    url.searchParams.set(key, value)
  return url.toString()
}

const restartBaselines = (userId: string, provider: ProviderId) =>
  db
    .update(workflows)
    .set({ baselinePending: true })
    .where(
      and(
        eq(workflows.userId, userId),
        inArray(
          sql`${workflows.graph} -> 'trigger' ->> 'type'`,
          registry.services
            .filter(
              service =>
                service.auth === "oauth2" && service.provider === provider
            )
            .flatMap(service => service.actions.map(({ id }) => id))
        )
      )
    )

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
      await restartBaselines(state.userId, state.provider)
    } catch (error) {
      console.error(error)
      return redirect(back(state.callbackURL, { error: "exchange_failed" }))
    }
    return redirect(back(state.callbackURL, { connected: state.serviceId }))
  },
  {
    params: t.Object({ provider: t.String() }),
    query: t.Object(
      {
        code: t.Optional(t.String()),
        state: t.Optional(t.String()),
        error: t.Optional(t.String())
      },
      { additionalProperties: true }
    ),
    response: { 400: ErrorBody },
    detail: {
      tags: ["Services"],
      summary: "Provider redirect after consent",
      description:
        "Stores the encrypted tokens and sends the user back to the callback URL given when connecting."
    }
  }
)
