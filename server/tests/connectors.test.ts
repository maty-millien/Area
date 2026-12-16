import { afterEach, beforeAll, describe, expect, it, spyOn } from "bun:test"

import { eq } from "drizzle-orm"

import { saveTokens } from "../src/connections/store"
import { db } from "../src/db/client"
import { connections, user } from "../src/db/schema"
import { registry } from "../src/services/registry"
import { signIn } from "./request"

let userId = ""

beforeAll(async () => {
  process.env.DISCORD_BOT_TOKEN = "bot-token"
  await signIn("connectors@example.com")
  const [found] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, "connectors@example.com"))
  if (!found) throw new Error("The test user is missing")
  userId = found.id
})

afterEach(async () => {
  await db.delete(connections)
})

const context = () => ({ userId, signal: new AbortController().signal })

const poll = (id: string, params: Record<string, unknown>) => {
  const type = registry.actions.get(id)
  if (!type) throw new Error(`${id} is missing`)
  return type.poll(params, context())
}

const run = (id: string, params: Record<string, unknown>) => {
  const type = registry.reactions.get(id)
  if (!type) throw new Error(`${id} is missing`)
  return type.run(params, context())
}

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : "")
  )

const answers = (...bodies: [unknown, number?][]) => {
  const spy = spyOn(globalThis, "fetch")
  for (const [body, status = 200] of bodies)
    spy.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))
  return spy
}

const sent = (spy: ReturnType<typeof answers>, index = 0) => {
  const [url, init] = spy.mock.calls[index] ?? []
  const headers = new Headers(init?.headers)
  return {
    url: typeof url === "string" ? url : "",
    method: init?.method ?? "GET",
    authorization: headers.get("authorization"),
    body:
      typeof init?.body === "string"
        ? (JSON.parse(init.body) as unknown)
        : undefined
  }
}

describe("GitHub", () => {
  it("asks the user to connect GitHub first", async () => {
    const spy = answers()
    expect(
      await failure(
        poll("github.workflow_run_failed", { repository: "acme/app" })
      )
    ).toContain("Connect GitHub first")
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it("publishes failed runs with the user's token", async () => {
    await saveTokens(userId, "github", { accessToken: "gho_user" })
    const spy = answers([
      {
        workflow_runs: [
          {
            id: 42,
            head_branch: "main",
            head_sha: "abc123",
            html_url: "https://github.com/acme/app/actions/runs/42",
            head_commit: { author: { email: "dev@acme.dev" } }
          }
        ]
      }
    ])
    expect(
      await poll("github.workflow_run_failed", { repository: "acme/app" })
    ).toEqual([
      {
        id: "42",
        outputs: {
          branch: "main",
          commit: "abc123",
          author_email: "dev@acme.dev",
          run_url: "https://github.com/acme/app/actions/runs/42"
        }
      }
    ])
    expect(sent(spy)).toMatchObject({
      url: "https://api.github.com/repos/acme/app/actions/runs?status=failure&per_page=30",
      authorization: "Bearer gho_user"
    })
    spy.mockRestore()
  })

  it("rejects repositories that are not owner/name", async () => {
    await saveTokens(userId, "github", { accessToken: "gho_user" })
    const spy = answers()
    expect(
      await failure(
        run("github.create_issue", {
          repository: "../../user",
          title: "Hi",
          body: ""
        })
      )
    ).toContain("is not a repository")
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it("creates an issue and explains a missing access", async () => {
    await saveTokens(userId, "github", { accessToken: "gho_user" })
    const spy = answers(
      [{ html_url: "https://github.com/acme/app/issues/7" }],
      [{ message: "Not Found" }, 404]
    )
    const params = { repository: "acme/app", title: "Build broke", body: "x" }
    expect(await run("github.create_issue", params)).toEqual({
      issue_url: "https://github.com/acme/app/issues/7"
    })
    expect(sent(spy)).toMatchObject({
      url: "https://api.github.com/repos/acme/app/issues",
      method: "POST",
      body: { title: "Build broke", body: "x" }
    })
    expect(await failure(run("github.create_issue", params))).toContain(
      "can't access acme/app"
    )
    spy.mockRestore()
  })
})

describe("Discord", () => {
  it("posts as the bot without pinging anyone", async () => {
    await saveTokens(userId, "discord", { accessToken: "d", guildId: "111" })
    const spy = answers([{ guild_id: "111" }], [{ id: "999" }])
    expect(
      await run("discord.post_message", {
        channelId: "222",
        content: "@everyone hello"
      })
    ).toEqual({ message_id: "999" })
    expect(sent(spy, 1)).toMatchObject({
      url: "https://discord.com/api/v10/channels/222/messages",
      method: "POST",
      authorization: "Bot bot-token",
      body: { content: "@everyone hello", allowed_mentions: { parse: [] } }
    })
    spy.mockRestore()
  })

  it("refuses channels outside the connected server", async () => {
    await saveTokens(userId, "discord", { accessToken: "d", guildId: "111" })
    const spy = answers([{ guild_id: "333" }])
    expect(
      await failure(
        run("discord.post_message", { channelId: "222", content: "hi" })
      )
    ).toContain("not in the Discord server you connected")
    expect(spy).toHaveBeenCalledTimes(1)
    spy.mockRestore()
  })

  it("needs a connection with a server", async () => {
    const spy = answers()
    expect(
      await failure(
        run("discord.post_message", { channelId: "222", content: "hi" })
      )
    ).toContain("Connect Discord first")
    await saveTokens(userId, "discord", { accessToken: "d" })
    expect(
      await failure(
        run("discord.post_message", { channelId: "222", content: "hi" })
      )
    ).toContain("add the bot to a server")
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it("publishes new messages and skips bots", async () => {
    await saveTokens(userId, "discord", { accessToken: "d", guildId: "111" })
    const spy = answers(
      [{ guild_id: "111" }],
      [
        [
          { id: "2", content: "loop", author: { username: "area", bot: true } },
          {
            id: "1",
            content: "deploy",
            author: { username: "ana", global_name: "Ana" }
          }
        ]
      ]
    )
    expect(await poll("discord.new_message", { channelId: "222" })).toEqual([
      {
        id: "1",
        outputs: {
          author: "Ana",
          content: "deploy",
          link: "https://discord.com/channels/111/222/1"
        }
      }
    ])
    spy.mockRestore()
  })
})
