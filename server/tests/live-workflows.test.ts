import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  setSystemTime,
  spyOn
} from "bun:test"

import { treaty } from "@elysiajs/eden"
import { and, eq } from "drizzle-orm"

import { app } from "../src/app"
import { saveTokens } from "../src/connections/store"
import { db } from "../src/db/client"
import { connections, events, user, workflows } from "../src/db/schema"
import { tick } from "../src/hooks/scheduler"
import type { Graph } from "../src/workflows/schemas"
import { ok, signIn } from "./request"

type Sent = {
  url: string
  method: string
  authorization: string | null
  body: unknown
}

type FailedRun = { id: number; branch: string }

const email = "live-workflows@example.com"
const guildId = "900"
const channelId = "123"
const issueUrl = "https://github.com/acme/app/issues/7"
const originalBotToken = process.env.DISCORD_BOT_TOKEN

let session = ""
let userId = ""
let failedRuns: FailedRun[] = []
let sent: Sent[] = []
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, "fetch">> | undefined

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  })

const githubRun = ({ id, branch }: FailedRun) => ({
  id,
  head_branch: branch,
  head_sha: `sha${id}`,
  html_url: `https://github.com/acme/app/actions/runs/${id}`,
  head_commit: { author: { email: "dev@acme.dev" } }
})

const answer = (url: string, method: string) => {
  if (url === `https://discord.com/api/v10/channels/${channelId}`)
    return json({ guild_id: guildId })
  if (
    url === `https://discord.com/api/v10/channels/${channelId}/messages` &&
    method === "POST"
  )
    return json({ id: `m${sent.length}` })
  if (
    url ===
    "https://api.github.com/repos/acme/app/actions/runs?status=failure&per_page=30"
  )
    return json({ workflow_runs: failedRuns.map(githubRun) })
  if (
    url === "https://api.github.com/repos/acme/app/issues" &&
    method === "POST"
  )
    return json({ html_url: issueUrl }, 201)
  return json({ message: "Not found" }, 404)
}

const fakeFetch = Object.assign(
  async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    const method = init?.method ?? "GET"
    const body = typeof init?.body === "string" ? init.body : undefined
    sent.push({
      url,
      method,
      authorization: new Headers(init?.headers).get("authorization"),
      body: body === undefined ? undefined : (JSON.parse(body) as unknown)
    })
    return answer(url, method)
  },
  { preconnect: globalThis.fetch.preconnect }
)

const fakeHttp = () => spyOn(globalThis, "fetch").mockImplementation(fakeFetch)

const posts = (url: string) =>
  sent.filter(call => call.method === "POST" && call.url === url)

const discordPosts = () =>
  posts(`https://discord.com/api/v10/channels/${channelId}/messages`)

const issuePosts = () => posts("https://api.github.com/repos/acme/app/issues")

const client = () => treaty(app, { headers: { cookie: session } }).api

const createEnabled = async (graph: Graph) => {
  const { id } = ok(await client().workflows.post({ name: "Live", graph }))
  ok(await client().workflows({ id }).patch({ enabled: true }))
  return id
}

const runsOf = async (id: string) =>
  ok(await client().workflows({ id }).runs.get())

const storedEvents = async (id: string) =>
  (
    await db
      .select({ eventId: events.eventId })
      .from(events)
      .where(eq(events.workflowId, id))
  )
    .map(({ eventId }) => eventId)
    .toSorted()

const scheduled = () => tick({ pollTimeoutMs: 2000 })

beforeAll(async () => {
  process.env.DISCORD_BOT_TOKEN = "bot-token"
  session = await signIn(email)
  const [found] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
  if (!found) throw new Error("The test user is missing")
  userId = found.id
})

beforeEach(async () => {
  failedRuns = []
  sent = []
  await saveTokens(userId, "github", { accessToken: "gho_live" })
  await saveTokens(userId, "discord", {
    accessToken: "discord-user",
    guildId
  })
  fetchSpy = fakeHttp()
})

afterEach(async () => {
  fetchSpy?.mockRestore()
  setSystemTime()
  await db.delete(workflows).where(eq(workflows.userId, userId))
  await db.delete(connections).where(eq(connections.userId, userId))
})

afterAll(async () => {
  if (originalBotToken === undefined) delete process.env.DISCORD_BOT_TOKEN
  else process.env.DISCORD_BOT_TOKEN = originalBotToken
  await db.delete(user).where(eq(user.id, userId))
})

describe("live workflows", () => {
  it("stores provider tokens encrypted", async () => {
    const [row] = await db
      .select()
      .from(connections)
      .where(
        and(eq(connections.userId, userId), eq(connections.provider, "github"))
      )
    expect(row).toBeDefined()
    expect(row?.ciphertext.toString("latin1")).not.toContain("gho_live")
  })

  it("posts the timer slot to Discord once per slot after the baseline", async () => {
    setSystemTime(new Date("2026-12-16T10:00:30Z"))
    const id = await createEnabled({
      trigger: {
        id: "trigger",
        type: "timer.every_n_minutes",
        params: { minutes: 1 }
      },
      steps: [
        {
          id: "notify",
          type: "discord.post_message",
          params: { channelId, content: "It is {{ trigger.time }}" }
        }
      ]
    })

    await scheduled()
    expect(await storedEvents(id)).toEqual(["2026-12-16T10:00:00.000Z"])
    expect(discordPosts()).toEqual([])
    expect(await runsOf(id)).toEqual([])

    await scheduled()
    expect(discordPosts()).toEqual([])

    setSystemTime(new Date("2026-12-16T10:01:05Z"))
    await scheduled()
    await scheduled()

    expect(discordPosts()).toEqual([
      {
        url: `https://discord.com/api/v10/channels/${channelId}/messages`,
        method: "POST",
        authorization: "Bot bot-token",
        body: {
          content: "It is 2026-12-16T10:01:00.000Z",
          allowed_mentions: { parse: [] }
        }
      }
    ])
    const runs = await runsOf(id)
    expect(runs).toHaveLength(1)
    expect(runs[0]).toMatchObject({
      status: "succeeded",
      failure: null,
      steps: [{ nodeId: "notify", status: "succeeded" }]
    })
    expect(await storedEvents(id)).toEqual([
      "2026-12-16T10:00:00.000Z",
      "2026-12-16T10:01:00.000Z"
    ])
  })

  it("opens an issue and posts its link for new failures on main only", async () => {
    const id = await createEnabled({
      trigger: {
        id: "trigger",
        type: "github.workflow_run_failed",
        params: { repository: "acme/app" }
      },
      steps: [],
      condition: {
        left: "{{ trigger.branch }}",
        operator: "equals",
        right: "main",
        ifTrue: [
          {
            id: "issue",
            type: "github.create_issue",
            params: {
              repository: "acme/app",
              title: "CI failed on {{ trigger.branch }}",
              body: "Run {{ trigger.run_url }} failed at {{ trigger.commit }}"
            }
          },
          {
            id: "notify",
            type: "discord.post_message",
            params: {
              channelId,
              content: "CI failed on main: {{ issue.issue_url }}"
            }
          }
        ],
        ifFalse: []
      }
    })

    failedRuns = [{ id: 1, branch: "main" }]
    await scheduled()
    expect(await storedEvents(id)).toEqual(["1"])
    expect(issuePosts()).toEqual([])
    expect(discordPosts()).toEqual([])
    expect(await runsOf(id)).toEqual([])

    failedRuns = [
      { id: 3, branch: "feature" },
      { id: 2, branch: "main" },
      { id: 1, branch: "main" }
    ]
    await scheduled()
    await scheduled()

    expect(issuePosts()).toEqual([
      {
        url: "https://api.github.com/repos/acme/app/issues",
        method: "POST",
        authorization: "Bearer gho_live",
        body: {
          title: "CI failed on main",
          body: "Run https://github.com/acme/app/actions/runs/2 failed at sha2"
        }
      }
    ])
    expect(discordPosts().map(({ body }) => body)).toEqual([
      {
        content: `CI failed on main: ${issueUrl}`,
        allowed_mentions: { parse: [] }
      }
    ])
    expect(
      sent
        .filter(({ url }) => url.startsWith("https://api.github.com/"))
        .every(({ authorization }) => authorization === "Bearer gho_live")
    ).toBe(true)

    const runs = await runsOf(id)
    expect(runs).toHaveLength(2)
    expect(runs.every(run => run.status === "succeeded")).toBe(true)
    const steps = runs
      .map(run =>
        run.steps.map(({ nodeId, status, branch }) =>
          branch ? `${nodeId}:${status}:${branch}` : `${nodeId}:${status}`
        )
      )
      .toSorted((a, b) => a.length - b.length)
    expect(steps).toEqual([
      ["condition:succeeded:false"],
      ["condition:succeeded:true", "issue:succeeded", "notify:succeeded"]
    ])
    expect(await storedEvents(id)).toEqual(["1", "2", "3"])
  })
})
