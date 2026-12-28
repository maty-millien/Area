import { mock, spyOn } from "bun:test"

import { saveTokens } from "@server/src/connections/store"
import { db } from "@server/src/db/client"
import { connections, workflows } from "@server/src/db/schema"
import type { Graph } from "@server/src/workflows/schemas"
import { request, signIn, userIdOf } from "@server/tests/request"
import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

export type Sent = {
  url: URL
  method: string
  token: string | null
  body: string
  signal: AbortSignal | null | undefined
}

export const googleUser = async (email: string) => {
  process.env.GOOGLE_CLIENT_ID = "google-client"
  process.env.GOOGLE_CLIENT_SECRET = "google-secret"
  return { session: await signIn(email), userId: await userIdOf(email) }
}

export const resetGoogle = async () => {
  mock.restore()
  await db.delete(workflows)
  await db.delete(connections)
}

export const json = (body: unknown, code = 200) =>
  new Response(JSON.stringify(body), { status: code })

const fakeFetch = (
  record: (call: Sent) => void,
  answer: (url: URL, method: string, body: string) => Response
) =>
  Object.assign(
    (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input instanceof Request ? input.url : input)
      const method = init?.method ?? "GET"
      const body = typeof init?.body === "string" ? init.body : ""
      const token = new Headers(init?.headers).get("authorization")
      record({ url, method, token, body, signal: init?.signal })
      return Promise.resolve(
        url.origin === "https://oauth2.googleapis.com"
          ? json({ access_token: "ya29.new", expires_in: 3600 })
          : answer(url, method, body)
      )
    },
    { preconnect: globalThis.fetch.preconnect }
  )

export const connectGoogle = async (
  userId: string,
  ...fake: Parameters<typeof fakeFetch>
) => {
  await saveTokens(userId, "google", { accessToken: "ya29.user" })
  spyOn(globalThis, "fetch").mockImplementation(fakeFetch(...fake))
}

export const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : "")
  )

export const expireToken = (userId: string) =>
  saveTokens(userId, "google", {
    accessToken: "ya29.user",
    refreshToken: "1//r",
    expiresAt: Date.now() - 1000
  })

export const startWorkflow = async (session: string, graph: Graph) => {
  const created = await request(
    "POST",
    "/api/workflows",
    { name: "Google", graph },
    session
  )
  const { id } = Value.Parse(t.Object({ id: t.String() }), await created.json())
  await request("PATCH", `/api/workflows/${id}`, { enabled: true }, session)
  return id
}

export const workflowRuns = async (session: string, id: string) => {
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
