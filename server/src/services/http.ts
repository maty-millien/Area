import { type ProviderId, providers } from "@server/src/connections/providers"
import type { TSchema } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

export const connectedTokens = async (userId: string, provider: ProviderId) => {
  const { freshTokens } = await import("@server/src/connections/store")
  const tokens = await freshTokens(userId, provider)
  if (!tokens) throw new Error(`Connect ${providers[provider].name} first`)
  return tokens
}

export class RequestFailed extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

export const requestJson = async <Schema extends TSchema>(
  schema: Schema,
  url: string,
  init: RequestInit & { describe: (status: number, body: unknown) => string }
) => {
  const { describe, ...rest } = init
  const response = await fetch(url, rest)
  const body: unknown = await response.json().catch(() => {})
  if (!response.ok)
    throw new RequestFailed(describe(response.status, body), response.status)
  if (!Value.Check(schema, body))
    throw new Error(`Unexpected answer from ${new URL(url).host}`)
  return body
}
