import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  spyOn
} from "bun:test"

import {
  freshTokens,
  readTokens,
  removeConnection,
  saveTokens
} from "@server/src/connections/store"
import { db } from "@server/src/db/client"
import { connections } from "@server/src/db/schema"
import { signIn, userIdOf } from "@server/tests/request"

const minute = 60_000

let userId = ""
let grants: URLSearchParams[] = []
let answer: () => Response | Promise<Response> = () => new Response()
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">> | undefined

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })

const fakeFetch = Object.assign(
  async (_: RequestInfo | URL, init?: RequestInit) => {
    if (init?.body instanceof URLSearchParams) grants.push(init.body)
    return answer()
  },
  { preconnect: globalThis.fetch.preconnect }
)

const connect = (
  expiresIn: number,
  refreshToken: string | undefined = "1//r"
) =>
  saveTokens(userId, "google", {
    accessToken: "ya29.old",
    refreshToken,
    expiresAt: Date.now() + expiresIn
  })

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : "")
  )

beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = "google-client"
  process.env.GOOGLE_CLIENT_SECRET = "google-secret"
  await signIn("refresh@example.com")
  userId = await userIdOf("refresh@example.com")
})

beforeEach(() => {
  grants = []
  answer = () => json({ access_token: "ya29.new", expires_in: 3600 })
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation(fakeFetch)
})

afterEach(async () => {
  fetchSpy?.mockRestore()
  await db.delete(connections)
})

describe("refreshing Google access tokens", () => {
  it("uses a valid token as it is", async () => {
    await connect(30 * minute)
    expect((await freshTokens(userId, "google"))?.accessToken).toBe("ya29.old")
    expect(grants).toHaveLength(0)
  })

  it("renews close to expiry, stores it encrypted and keeps the refresh token", async () => {
    await connect(minute)
    expect((await freshTokens(userId, "google"))?.accessToken).toBe("ya29.new")
    expect(Object.fromEntries(grants[0] ?? [])).toEqual({
      client_id: "google-client",
      client_secret: "google-secret",
      grant_type: "refresh_token",
      refresh_token: "1//r"
    })
    const stored = await readTokens(userId, "google")
    expect(stored).toMatchObject({
      accessToken: "ya29.new",
      refreshToken: "1//r"
    })
    expect(stored?.expiresAt).toBeGreaterThan(Date.now() + 50 * minute)
    const [row] = await db.select().from(connections)
    expect(row?.ciphertext.toString("latin1")).not.toContain("ya29")
  })

  it("stores a replacement refresh token", async () => {
    await connect(-minute)
    answer = () =>
      json({
        access_token: "ya29.new",
        refresh_token: "1//next",
        expires_in: 3600
      })
    await freshTokens(userId, "google")
    expect((await readTokens(userId, "google"))?.refreshToken).toBe("1//next")
  })

  it("renews once for concurrent requests", async () => {
    await connect(-minute)
    const found = await Promise.all(
      Array.from({ length: 8 }, () => freshTokens(userId, "google"))
    )
    expect(new Set(found.map(tokens => tokens?.accessToken))).toEqual(
      new Set(["ya29.new"])
    )
    expect(grants).toHaveLength(1)
  })

  it("does not restore a connection removed during the renewal", async () => {
    await connect(-minute)
    answer = async () => {
      await removeConnection(userId, "google")
      return json({ access_token: "ya29.new", expires_in: 3600 })
    }
    expect(await freshTokens(userId, "google")).toBeUndefined()
    expect(await readTokens(userId, "google")).toBeUndefined()
  })

  it.each([200, 400])(
    "keeps newer credentials saved during the renewal (%i)",
    async status => {
      await connect(-minute)
      answer = async () => {
        await saveTokens(userId, "google", {
          accessToken: "ya29.reconnected",
          expiresAt: Date.now() + 60 * minute
        })
        return status === 200
          ? json({ access_token: "ya29.new", expires_in: 3600 })
          : json({ error: "invalid_grant" }, status)
      }
      expect((await freshTokens(userId, "google"))?.accessToken).toBe(
        "ya29.reconnected"
      )
      expect((await readTokens(userId, "google"))?.accessToken).toBe(
        "ya29.reconnected"
      )
    }
  )

  it("asks to reconnect when the refresh token is missing or rejected", async () => {
    await saveTokens(userId, "google", {
      accessToken: "ya29.old",
      expiresAt: Date.now() - minute
    })
    expect(await failure(freshTokens(userId, "google"))).toContain(
      "reconnect Google"
    )
    expect(grants).toHaveLength(0)
    await connect(-minute)
    answer = () => json({ error: "invalid_grant" }, 400)
    expect(await failure(freshTokens(userId, "google"))).toContain(
      "reconnect Google"
    )
  })

  it("survives a provider error while the token is still valid, then retries", async () => {
    answer = () => json({ error: "internal" }, 503)
    await connect(minute)
    expect((await freshTokens(userId, "google"))?.accessToken).toBe("ya29.old")
    await connect(-minute)
    const message = await failure(freshTokens(userId, "google"))
    expect(message).toBe("Google answered 503 to the token request")
    answer = () => json({ access_token: "ya29.new", expires_in: 3600 })
    expect((await freshTokens(userId, "google"))?.accessToken).toBe("ya29.new")
  })

  it("never logs or reports credentials", async () => {
    const log = spyOn(console, "log")
    const error = spyOn(console, "error")
    await connect(-minute)
    answer = () => json({ error: "invalid_grant", detail: "1//r" }, 400)
    const message = await failure(freshTokens(userId, "google"))
    expect(message).not.toMatch(/ya29|1\/\/r|google-secret/)
    expect(log).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    log.mockRestore()
    error.mockRestore()
  })

  it("leaves other providers alone", async () => {
    await saveTokens(userId, "discord", {
      accessToken: "d",
      refreshToken: "r",
      expiresAt: Date.now() - minute,
      guildId: "1"
    })
    expect((await freshTokens(userId, "discord"))?.guildId).toBe("1")
    expect(grants).toHaveLength(0)
  })
})
