import { afterEach, beforeAll, describe, expect, it, spyOn } from "bun:test"

import { readTokens, saveTokens } from "@server/src/connections/store"
import { db } from "@server/src/db/client"
import { connections } from "@server/src/db/schema"
import { request, signIn, userIdOf } from "@server/tests/request"
import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

const callbackURL = "area://settings"

let userId = ""

beforeAll(async () => {
  process.env.GITHUB_CLIENT_ID = "github-client"
  process.env.GITHUB_CLIENT_SECRET = "github-secret"
  process.env.GOOGLE_CLIENT_ID = "google-client"
  process.env.GOOGLE_CLIENT_SECRET = "google-secret"
  userId = await userIdOf("test@example.com")
})

afterEach(async () => {
  await db.delete(connections)
})

const connected = async (session?: string) => {
  const response = await request("GET", "/api/services", undefined, session)
  const list = Value.Parse(
    t.Array(t.Object({ id: t.String(), connected: t.Boolean() })),
    await response.json()
  )
  return Object.fromEntries(
    list.map(service => [service.id, service.connected])
  )
}

const startConnect = async (service = "github") => {
  const response = await connect(service)
  const { url } = Value.Parse(
    t.Object({ url: t.String() }),
    await response.json()
  )
  return new URL(url)
}

const callback = (provider: string, query: Record<string, string>) =>
  request(
    "GET",
    `/api/oauth/${provider}/callback?${new URLSearchParams(query)}`,
    undefined,
    null
  )

const connect = (service: string, body = { callbackURL }) =>
  request("POST", `/api/services/${service}/connect`, body)

const answer = (body: object, status = 200) =>
  spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), { status })
  )

describe("listing services", () => {
  it("shows OAuth services as not connected until the user connects them", async () => {
    expect(await connected()).toMatchObject({
      github: false,
      gmail: false,
      timer: true
    })
    await saveTokens(userId, "google", { accessToken: "ya29" })
    expect(await connected()).toMatchObject({
      github: false,
      gmail: true,
      gcalendar: true
    })
  })

  it("gives the provider of each OAuth service and none to the others", async () => {
    const response = await request("GET", "/api/services")
    const list = Value.Parse(
      t.Array(t.Object({ id: t.String(), provider: t.Optional(t.Unknown()) })),
      await response.json()
    )
    const google = { id: "google", name: "Google" }
    expect(
      Object.fromEntries(list.map(({ id, provider }) => [id, provider]))
    ).toEqual({
      gmail: google,
      gcalendar: google,
      github: { id: "github", name: "GitHub" },
      discord: { id: "discord", name: "Discord" },
      timer: undefined,
      ical: undefined,
      weather: undefined,
      inbox: undefined
    })
  })

  it("hides another user's connections", async () => {
    await saveTokens(userId, "github", { accessToken: "gho_secret" })
    const other = await signIn("other-connections@example.com")
    expect((await connected(other)).github).toBe(false)
  })
})

describe("starting a connection", () => {
  it("sends the user to the provider's consent page", async () => {
    const url = await startConnect()
    expect(url.origin + url.pathname).toBe(
      "https://github.com/login/oauth/authorize"
    )
    expect(url.searchParams.get("client_id")).toBe("github-client")
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost/api/oauth/github/callback"
    )
    expect(url.searchParams.get("scope")).toBe("repo")
    expect(url.searchParams.get("state")).toBeTruthy()
  })

  it("asks Google for offline access to Gmail and Calendar", async () => {
    const url = await startConnect("gcalendar")
    expect(url.searchParams.get("access_type")).toBe("offline")
    expect(url.searchParams.get("scope")).toContain("calendar.events")
  })

  it("refuses services it can't connect", async () => {
    expect((await connect("missing")).status).toBe(404)
    expect((await connect("timer")).status).toBe(400)
    expect((await connect("discord")).status).toBe(503)
    const untrusted = await connect("github", {
      callbackURL: "https://evil.example/steal"
    })
    expect(untrusted.status).toBe(400)
    expect(
      (
        await connect("github", {
          callbackURL: "http://localhost:1@evil.example"
        })
      ).status
    ).toBe(400)
  })

  it("needs a session", async () => {
    const response = await request(
      "POST",
      "/api/services/github/connect",
      { callbackURL },
      null
    )
    expect(response.status).toBe(401)
  })
})

describe("coming back from the provider", () => {
  it("stores the encrypted tokens and returns to the app", async () => {
    const state = (await startConnect()).searchParams.get("state") ?? ""
    const fetch = answer({ access_token: "gho_secret", scope: "repo" })
    try {
      const response = await callback("github", { code: "abc", state })
      expect(response.status).toBe(302)
      expect(response.headers.get("location")).toBe(
        "area://settings?connected=github"
      )
      const body = fetch.mock.calls[0]?.[1]?.body
      expect(body).toBeInstanceOf(URLSearchParams)
      const sent = new URLSearchParams(
        body instanceof URLSearchParams ? body : undefined
      )
      expect(sent.get("code")).toBe("abc")
      expect(sent.get("client_secret")).toBe("github-secret")
    } finally {
      fetch.mockRestore()
    }
    const [row] = await db.select().from(connections)
    expect(row?.ciphertext.toString()).not.toContain("gho_secret")
    expect(await readTokens(userId, "github")).toEqual({
      accessToken: "gho_secret"
    })
    expect((await connected()).github).toBe(true)
  })

  it("accepts the extra parameters Discord adds after installing the bot", async () => {
    process.env.DISCORD_CLIENT_ID = "discord-client"
    process.env.DISCORD_CLIENT_SECRET = "discord-secret"
    const fetch = answer({
      access_token: "discord_secret",
      guild: { id: "42" }
    })
    try {
      const state =
        (await startConnect("discord")).searchParams.get("state") ?? ""
      const response = await callback("discord", {
        code: "abc",
        state,
        iss: "https://discord.com",
        guild_id: "42",
        permissions: "68608"
      })
      expect(response.status).toBe(302)
      expect(response.headers.get("location")).toBe(
        "area://settings?connected=discord"
      )
    } finally {
      fetch.mockRestore()
      delete process.env.DISCORD_CLIENT_ID
      delete process.env.DISCORD_CLIENT_SECRET
    }
    expect(await readTokens(userId, "discord")).toEqual({
      accessToken: "discord_secret",
      guildId: "42"
    })
  })

  it("returns the provider's error when the user refuses", async () => {
    const state = (await startConnect()).searchParams.get("state") ?? ""
    const response = await callback("github", { error: "access_denied", state })
    expect(response.headers.get("location")).toBe(
      "area://settings?error=access_denied"
    )
    expect(await readTokens(userId, "github")).toBeUndefined()
  })

  it("saves nothing when the provider refuses the code", async () => {
    const state = (await startConnect()).searchParams.get("state") ?? ""
    const fetch = answer({ error: "bad_verification_code" })
    const error = spyOn(console, "error").mockImplementation(() => {})
    try {
      const response = await callback("github", { code: "abc", state })
      expect(response.headers.get("location")).toBe(
        "area://settings?error=exchange_failed"
      )
    } finally {
      fetch.mockRestore()
      error.mockRestore()
    }
    expect(await readTokens(userId, "github")).toBeUndefined()
  })

  it("refuses a forged or reused state on another provider", async () => {
    const state = (await startConnect()).searchParams.get("state") ?? ""
    const forged = `${state.slice(0, -2)}AA`
    expect(
      (await callback("github", { code: "abc", state: forged })).status
    ).toBe(400)
    expect((await callback("google", { code: "abc", state })).status).toBe(400)
    expect((await callback("github", { code: "abc" })).status).toBe(400)
  })
})

describe("disconnecting", () => {
  it("deletes the tokens", async () => {
    await saveTokens(userId, "github", { accessToken: "gho_secret" })
    const response = await request("DELETE", "/api/services/github")
    expect(response.status).toBe(204)
    expect(await readTokens(userId, "github")).toBeUndefined()
  })

  it("answers 404 for an unknown service", async () => {
    expect((await request("DELETE", "/api/services/missing")).status).toBe(404)
  })
})
