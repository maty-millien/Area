import { open, seal } from "@server/src/connections/crypto"
import {
  credentials,
  ProviderId,
  providers,
  redirectUri
} from "@server/src/connections/providers"
import { type Static, Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

const Tokens = t.Object({
  accessToken: t.String(),
  refreshToken: t.Optional(t.String()),
  expiresAt: t.Optional(t.Number()),
  guildId: t.Optional(t.String())
})

export type Tokens = Static<typeof Tokens>

export const parseTokens = (text: string) => {
  const value: unknown = JSON.parse(text)
  return Value.Parse(Tokens, value)
}

const State = t.Object({
  userId: t.String(),
  serviceId: t.String(),
  provider: ProviderId,
  callbackURL: t.String(),
  expiresAt: t.Number()
})

type State = Static<typeof State>

const TokenResponse = t.Object({
  access_token: t.String(),
  refresh_token: t.Optional(t.String()),
  expires_in: t.Optional(t.Number()),
  guild: t.Optional(t.Object({ id: t.String() }))
})

const Refusal = t.Object({ error: t.Literal("invalid_grant") })

export class ReconnectNeeded extends Error {
  constructor(provider: ProviderId) {
    const { name } = providers[provider]
    super(`${name} access expired or was revoked, reconnect ${name}`)
  }
}

const stateContext = "oauth-state"
const stateLifetime = 10 * 60 * 1000

export const encodeState = (state: Omit<State, "expiresAt">) => {
  const { ciphertext, iv, tag } = seal(
    JSON.stringify({ ...state, expiresAt: Date.now() + stateLifetime }),
    stateContext
  )
  return [iv, tag, ciphertext].map(part => part.toString("base64url")).join(".")
}

export const decodeState = (value: string): State | undefined => {
  const [iv, tag, ciphertext] = value
    .split(".")
    .map(part => Buffer.from(part, "base64url"))
  if (!iv || !tag || !ciphertext) return undefined
  try {
    const state: unknown = JSON.parse(
      open({ ciphertext, iv, tag }, stateContext)
    )
    return Value.Check(State, state) && state.expiresAt > Date.now()
      ? state
      : undefined
  } catch {
    return undefined
  }
}

export const authorizeUrl = (provider: ProviderId, state: string) => {
  const client = credentials(provider)
  if (!client) return
  const url = new URL(providers[provider].authorizeUrl)
  url.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri(provider),
    response_type: "code",
    scope: providers[provider].scope,
    state,
    ...providers[provider].params
  }).toString()
  return url.toString()
}

const requestTokens = async (
  provider: ProviderId,
  grant: Record<string, string>
) => {
  const client = credentials(provider)
  if (!client) throw new Error(`${providers[provider].name} is not configured`)
  const response = await fetch(providers[provider].tokenUrl, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: client.clientId,
      client_secret: client.clientSecret,
      ...grant
    }),
    signal: AbortSignal.timeout(10_000)
  })
  const body: unknown = await response.json().catch(() => {})
  if (Value.Check(Refusal, body)) throw new ReconnectNeeded(provider)
  if (!response.ok || !Value.Check(TokenResponse, body))
    throw new Error(
      `${providers[provider].name} answered ${response.status} to the token request`
    )
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    expiresAt: body.expires_in
      ? Date.now() + body.expires_in * 1000
      : undefined,
    guildId: body.guild?.id
  }
}

export const exchangeCode = (provider: ProviderId, code: string) =>
  requestTokens(provider, {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(provider)
  })

export const refreshTokens = async (
  provider: ProviderId,
  tokens: Tokens
): Promise<Tokens> => {
  if (!tokens.refreshToken) throw new ReconnectNeeded(provider)
  const renewed = await requestTokens(provider, {
    grant_type: "refresh_token",
    refresh_token: tokens.refreshToken
  })
  return {
    ...tokens,
    accessToken: renewed.accessToken,
    refreshToken: renewed.refreshToken ?? tokens.refreshToken,
    expiresAt: renewed.expiresAt
  }
}
