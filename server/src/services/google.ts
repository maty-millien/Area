import type { NodeContext } from "@server/src/services/define"
import { connectedTokens } from "@server/src/services/http"
import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

const Refusal = t.Object({
  error: t.Object({ errors: t.Array(t.Object({ reason: t.String() })) })
})

const describeFor = (name: string) => (status: number, body: unknown) => {
  const reasons = Value.Check(Refusal, body)
    ? body.error.errors.map(({ reason }) => reason)
    : []
  if (status === 401) return "Google refused the connection, reconnect Google"
  if (
    status === 429 ||
    reasons.some(reason => /^((user)?rateLimit|quota)Exceeded$/i.test(reason))
  )
    return `${name} received too many requests, try again later`
  if (reasons.includes("accessNotConfigured"))
    return `The ${name} API is not enabled for this AREA server`
  return status === 403
    ? `Google refused access to ${name}, reconnect Google and allow ${name}`
    : `${name} answered ${status}`
}

export const googleInit = async (
  name: string,
  { userId, signal }: NodeContext,
  init: RequestInit = {}
) => {
  const { accessToken } = await connectedTokens(userId, "google")
  return {
    ...init,
    signal,
    headers: {
      accept: "application/json",
      authorization: `Bearer ${accessToken}`,
      ...(init.body ? { "content-type": "application/json" } : {})
    },
    describe: describeFor(name)
  }
}

export type GoogleInit = Awaited<ReturnType<typeof googleInit>>
