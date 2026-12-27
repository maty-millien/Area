import { type Static, Type as t } from "@sinclair/typebox"

export const ProviderId = t.Union([
  t.Literal("google"),
  t.Literal("github"),
  t.Literal("discord")
])

export type ProviderId = Static<typeof ProviderId>

type Provider = {
  name: string
  env: string
  authorizeUrl: string
  tokenUrl: string
  scope: string
  params: Record<string, string>
  refreshes: boolean
}

export const providers: Record<ProviderId, Provider> = {
  google: {
    name: "Google",
    env: "GOOGLE",
    authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scope: [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.send",
      "https://www.googleapis.com/auth/calendar.events"
    ].join(" "),
    params: { access_type: "offline", prompt: "consent" },
    refreshes: true
  },
  github: {
    name: "GitHub",
    env: "GITHUB",
    authorizeUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scope: "repo",
    params: {},
    refreshes: false
  },
  discord: {
    name: "Discord",
    env: "DISCORD",
    authorizeUrl: "https://discord.com/oauth2/authorize",
    tokenUrl: "https://discord.com/api/oauth2/token",
    scope: "identify bot",
    params: { permissions: "68608" },
    refreshes: false
  }
}

export const isProvider = (id: string): id is ProviderId =>
  Object.hasOwn(providers, id)

export const credentials = (id: ProviderId) => {
  const clientId = process.env[`${providers[id].env}_CLIENT_ID`]
  const clientSecret = process.env[`${providers[id].env}_CLIENT_SECRET`]
  return clientId && clientSecret ? { clientId, clientSecret } : undefined
}

export const redirectUri = (id: ProviderId) =>
  `${process.env.BETTER_AUTH_URL}/api/oauth/${id}/callback`
