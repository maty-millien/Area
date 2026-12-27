import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  spyOn
} from "bun:test"

import { encodeState } from "@server/src/connections/oauth"
import { saveTokens } from "@server/src/connections/store"
import { db } from "@server/src/db/client"
import { connections, workflows } from "@server/src/db/schema"
import { tick } from "@server/src/runs/scheduler"
import { registry } from "@server/src/services/registry"
import type { Graph } from "@server/src/workflows/schemas"
import { request, signIn, userIdOf } from "@server/tests/request"
import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

type FakeMail = { id: string; from: string; subject: string; snippet: string }
type Sent = { url: URL; method: string; token: string | null; body: string }

const api = "https://gmail.googleapis.com/gmail/v1/users/me/messages"
const email = "gmail@example.com"

let session = ""
let userId = ""
let inbox: FakeMail[] = []
let perPage = 100
let status = 200
let reason = ""
let missing = ""
let sent: Sent[] = []
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">> | undefined

const json = (body: unknown, code = 200) =>
  new Response(JSON.stringify(body), { status: code })

const mail = (id: string): FakeMail => ({
  id,
  from: "Ana <ana@acme.dev>",
  subject: `Subject ${id}`,
  snippet: "It&#39;s &lt;done&gt; &amp;lt;"
})

const answer = (url: URL, method: string) => {
  if (url.origin === "https://oauth2.googleapis.com")
    return json({ access_token: "ya29.new", expires_in: 3600 })
  if (status !== 200)
    return json(
      { error: { message: "ya29.user", errors: [{ reason }] } },
      status
    )
  if (url.href === `${api}/send` && method === "POST")
    return json({ id: "sent-1" })
  if (url.origin + url.pathname === api) {
    const start = Number(url.searchParams.get("pageToken") ?? 0)
    const end = start + perPage
    return json({
      ...(inbox.length > 0
        ? { messages: inbox.slice(start, end).map(({ id }) => ({ id })) }
        : {}),
      ...(end < inbox.length ? { nextPageToken: String(end) } : {})
    })
  }
  const found = inbox.find(({ id }) => url.pathname.endsWith(`/${id}`))
  return found && found.id !== missing
    ? json({
        id: found.id,
        snippet: found.snippet,
        payload: {
          headers: [
            { name: "FROM", value: found.from },
            { name: "Subject", value: found.subject }
          ]
        }
      })
    : json({}, 404)
}

const fakeFetch = Object.assign(
  (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const method = init?.method ?? "GET"
    sent.push({
      url,
      method,
      token: new Headers(init?.headers).get("authorization"),
      body: typeof init?.body === "string" ? init.body : ""
    })
    return Promise.resolve(answer(url, method))
  },
  { preconnect: globalThis.fetch.preconnect }
)

const context = () => ({ userId, signal: new AbortController().signal })

const poll = (query = "from:ana", owner = userId) => {
  const type = registry.actions.get("gmail.new_mail")
  if (!type) throw new Error("gmail.new_mail is missing")
  return type.poll({ query }, { ...context(), userId: owner })
}

const send = (params: { to: string; subject: string; body: string }) => {
  const type = registry.reactions.get("gmail.send_mail")
  if (!type) throw new Error("gmail.send_mail is missing")
  return type.run(params, context())
}

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : "")
  )

const sentMails = () =>
  sent
    .filter(({ url }) => url.href === `${api}/send`)
    .map(({ body }) => {
      const { raw } = Value.Parse(
        t.Object({ raw: t.String() }),
        JSON.parse(body)
      )
      const [head = "", content = ""] = Buffer.from(raw, "base64url")
        .toString()
        .split("\r\n\r\n")
      const subject = [...head.matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)]
        .map(([, part = ""]) => Buffer.from(part, "base64").toString())
        .join("")
      return {
        head,
        subject,
        to: /^To: (.*)$/m.exec(head)?.[1]?.trim(),
        body: Buffer.from(content, "base64").toString()
      }
    })

beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = "google-client"
  process.env.GOOGLE_CLIENT_SECRET = "google-secret"
  session = await signIn(email)
  userId = await userIdOf(email)
})

beforeEach(async () => {
  inbox = []
  perPage = 100
  status = 200
  reason = ""
  missing = ""
  sent = []
  await saveTokens(userId, "google", { accessToken: "ya29.user" })
  fetchSpy = spyOn(globalThis, "fetch").mockImplementation(fakeFetch)
})

afterEach(async () => {
  fetchSpy?.mockRestore()
  await db.delete(workflows)
  await db.delete(connections)
})

describe("gmail.new_mail", () => {
  it("publishes received mails, oldest first", async () => {
    inbox = [mail("a2"), mail("a1")]
    expect(await poll("from:ana OR from:bob")).toEqual(
      ["a1", "a2"].map(id => ({
        id,
        outputs: {
          from: "Ana <ana@acme.dev>",
          subject: `Subject ${id}`,
          snippet: "It's <done> &lt;",
          link: `https://mail.google.com/mail/#all/${id}`
        }
      }))
    )
    expect(sent[0]?.url.searchParams.get("q")).toMatch(
      /^\(from:ana OR from:bob\) after:\d+ -in:sent -in:drafts$/
    )
    expect(sent.every(({ token }) => token === "Bearer ya29.user")).toBe(true)
  })

  it("accepts an empty search and an empty mailbox", async () => {
    expect(await poll(" ")).toEqual([])
    expect(sent[0]?.url.searchParams.get("q")).toMatch(/^after:/)
  })

  it("follows pages up to a limit and reads each mail once", async () => {
    inbox = Array.from({ length: 50 }, (_, index) => mail(`b${index}`))
    perPage = 30
    expect(await poll()).toHaveLength(50)
    expect(sent).toHaveLength(2 + 50)
    sent = []
    expect(await poll()).toHaveLength(50)
    expect(sent).toHaveLength(2)
    perPage = 10
    expect(await poll()).toHaveLength(20)
  })

  it("never shows a user the mail another user has read", async () => {
    await signIn("other-gmail@example.com")
    const other = await userIdOf("other-gmail@example.com")
    await saveTokens(other, "google", { accessToken: "ya29.other" })
    inbox = [mail("g1")]
    await poll()
    inbox = [{ ...mail("g1"), subject: "Other mailbox" }]
    const [found] = await poll("from:ana", other)
    expect(found?.outputs.subject).toBe("Other mailbox")
  })

  it("skips a mail deleted while reading", async () => {
    inbox = [mail("c2"), mail("c1")]
    missing = "c2"
    expect((await poll()).map(({ id }) => id)).toEqual(["c1"])
  })

  it.each([
    [401, "authError", "reconnect Google"],
    [403, "insufficientPermissions", "allow Gmail"],
    [403, "userRateLimitExceeded", "too many requests"],
    [403, "rateLimitExceeded", "too many requests"],
    [403, "accessNotConfigured", "API is not enabled"],
    [429, "", "too many requests"],
    [500, "backendError", "Gmail answered 500"]
  ])(
    "explains a %i %s without exposing the token",
    async (code, why, expected) => {
      status = code
      reason = why
      const message = await failure(poll())
      expect(message).toContain(expected)
      expect(message).not.toContain("ya29")
    }
  )

  it("needs a Google connection", async () => {
    await db.delete(connections)
    expect(await failure(poll())).toBe("Connect Google first")
    expect(sent).toHaveLength(0)
  })
})

describe("gmail.send_mail", () => {
  it("sends accents and long texts", async () => {
    const subject = "Été 🎉 ".repeat(20).trim()
    const body = "Ligne accentuée é\n".repeat(20)
    expect(await send({ to: "bob@acme.dev", subject, body })).toEqual({
      message_id: "sent-1"
    })
    expect(sentMails()[0]).toMatchObject({ to: "bob@acme.dev", subject, body })
    expect(
      sentMails()[0]
        ?.head.split("\r\n")
        .every(line => line.length <= 76)
    ).toBe(true)
  })

  it("marks the mail as automatic", async () => {
    await send({ to: "bob@acme.dev", subject: "Hi", body: "" })
    expect(sentMails()[0]?.head).toContain("Auto-Submitted: auto-generated")
  })

  it("answers the sender of a mail", async () => {
    await send({ to: '"x@evil.dev" <ana@acme.dev>', subject: "Re", body: "" })
    expect(sentMails()[0]?.to).toBe("ana@acme.dev")
  })

  it("keeps line breaks out of the headers", async () => {
    await send({
      to: "bob@acme.dev",
      subject: "Hi\r\nBcc: spy@evil.dev",
      body: ""
    })
    expect(sentMails()[0]?.head).not.toContain("Bcc")
    expect(sentMails()[0]?.subject).toBe("Hi Bcc: spy@evil.dev")
  })

  it.each([
    "",
    "bob",
    "bob@acme.dev\r\nBcc: spy@evil.dev",
    "bob@acme.dev, spy@evil.dev"
  ])("refuses the recipient %j", async to => {
    expect(await failure(send({ to, subject: "Hi", body: "" }))).toContain(
      "is not an email address"
    )
    expect(sent).toHaveLength(0)
  })

  it("reports a provider failure once", async () => {
    status = 500
    expect(
      await failure(send({ to: "bob@acme.dev", subject: "Hi", body: "" }))
    ).toBe("Gmail answered 500")
    expect(sent).toHaveLength(1)
  })
})

const runs = async (id: string) => {
  const response = await request(
    "GET",
    `/api/workflows/${id}/runs`,
    undefined,
    session
  )
  return Value.Parse(
    t.Array(
      t.Object({
        status: t.String(),
        failure: t.Union([t.Null(), t.Object({ message: t.String() })])
      })
    ),
    await response.json()
  )
}

describe("Gmail workflow", () => {
  const graph: Graph = {
    trigger: {
      id: "trigger",
      type: "gmail.new_mail",
      params: { query: "in:inbox" }
    },
    steps: [
      {
        id: "reply",
        type: "gmail.send_mail",
        params: {
          to: "{{ trigger.from }}",
          subject: "Re: {{ trigger.subject }}",
          body: "{{ trigger.snippet }}"
        }
      }
    ]
  }

  const start = async () => {
    const created = await request(
      "POST",
      "/api/workflows",
      { name: "Mail", graph },
      session
    )
    const { id } = Value.Parse(
      t.Object({ id: t.String() }),
      await created.json()
    )
    await request("PATCH", `/api/workflows/${id}`, { enabled: true }, session)
    return id
  }

  it("ignores existing mails, then answers each new one once", async () => {
    inbox = [mail("d1")]
    const id = await start()
    await tick()
    expect(sentMails()).toHaveLength(0)
    inbox = [mail("d2"), mail("d1")]
    await tick()
    await tick()
    expect(sentMails().map(({ to, subject }) => [to, subject])).toEqual([
      ["ana@acme.dev", "Re: Subject d2"]
    ])
    expect(await runs(id)).toEqual([{ status: "succeeded", failure: null }])
  })

  it("ignores the mails already there when Google is connected again", async () => {
    await start()
    const [other] = await db
      .insert(workflows)
      .values({
        userId,
        name: "Timer",
        graph: {
          ...graph,
          trigger: {
            id: "trigger",
            type: "timer.every_n_minutes",
            params: { minutes: 5 }
          }
        },
        baselinePending: false
      })
      .returning()
    await tick()
    inbox = [mail("h2"), mail("h1")]
    const state = encodeState({
      userId,
      provider: "google",
      serviceId: "gmail",
      callbackURL: "area://settings"
    })
    const response = await request(
      "GET",
      `/api/oauth/google/callback?${new URLSearchParams({ code: "abc", state })}`,
      undefined,
      null
    )
    expect(response.headers.get("location")).toContain("connected=gmail")
    const saved = await db.select().from(workflows)
    expect(saved.find(({ id }) => id === other?.id)?.baselinePending).toBe(
      false
    )
    await tick()
    expect(sentMails()).toHaveLength(0)
    inbox = [mail("h3"), ...inbox]
    await tick()
    expect(sentMails().map(({ subject }) => subject)).toEqual([
      "Re: Subject h3"
    ])
  })

  it("keeps running after the access token expires", async () => {
    const id = await start()
    await tick()
    await saveTokens(userId, "google", {
      accessToken: "ya29.user",
      refreshToken: "1//r",
      expiresAt: Date.now() - 1000
    })
    sent = []
    inbox = [mail("e1")]
    await tick()
    expect(sentMails()).toHaveLength(1)
    expect(
      sent
        .filter(({ url }) => url.href.startsWith(api))
        .every(({ token }) => token === "Bearer ya29.new")
    ).toBe(true)
    expect(await runs(id)).toEqual([{ status: "succeeded", failure: null }])
  })

  it("records a failed send without repeating it", async () => {
    const id = await start()
    await tick()
    inbox = [{ ...mail("f1"), from: "nobody" }]
    await tick()
    await tick()
    const [found, ...others] = await runs(id)
    expect(others).toEqual([])
    expect(found?.status).toBe("failed")
    expect(found?.failure?.message).toContain("not an email address")
  })
})
