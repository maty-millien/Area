import { afterAll, beforeAll, describe, expect, it } from "bun:test"

import { app } from "@server/src/app"
import { db } from "@server/src/db/client"
import { inbox, user, workflows } from "@server/src/db/schema"
import { runWorkflow } from "@server/src/runs/engine"
import { api, ok, request, workflowInput } from "@server/tests/request"
import { type Static, Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"
import { eq } from "drizzle-orm"

const Schema = t.Recursive(This =>
  t.Object({
    type: t.Optional(t.Union([t.String(), t.Array(t.String())])),
    const: t.Optional(t.Unknown()),
    enum: t.Optional(t.Array(t.Unknown())),
    anyOf: t.Optional(t.Array(This)),
    properties: t.Optional(t.Record(t.String(), This)),
    patternProperties: t.Optional(t.Record(t.String(), This)),
    additionalProperties: t.Optional(t.Union([t.Boolean(), This])),
    required: t.Optional(t.Array(t.String())),
    items: t.Optional(This),
    minLength: t.Optional(t.Number())
  })
)

type Schema = Static<typeof Schema>

const JsonContent = t.Object({
  "application/json": t.Object({ schema: Schema })
})

const Document = t.Object({
  paths: t.Record(
    t.String(),
    t.Record(
      t.String(),
      t.Object({
        responses: t.Record(
          t.String(),
          t.Object({
            content: t.Optional(t.Unknown())
          })
        )
      })
    )
  )
})

const kind = (value: unknown) =>
  value === null
    ? "null"
    : Array.isArray(value)
      ? "array"
      : Number.isInteger(value)
        ? "integer"
        : typeof value

const violations = (schema: Schema, value: unknown, at = "$"): string[] => {
  if (schema.anyOf)
    return schema.anyOf.some(option => violations(option, value).length === 0)
      ? []
      : [`${at} matches no allowed shape`]
  const types = schema.type === undefined ? [] : [schema.type].flat()
  const actual = kind(value)
  if (
    types.length > 0 &&
    !types.includes(actual) &&
    !(actual === "integer" && types.includes("number"))
  )
    return [`${at} is ${actual}, expected ${types.join(" or ")}`]
  if (schema.const !== undefined && value !== schema.const)
    return [`${at} is not ${JSON.stringify(schema.const)}`]
  if (schema.enum && !schema.enum.includes(value))
    return [`${at} is not one of ${JSON.stringify(schema.enum)}`]
  if (typeof value === "string" && value.length < (schema.minLength ?? 0))
    return [`${at} is too short`]
  if (Array.isArray(value)) {
    const { items } = schema
    return items
      ? value.flatMap((item, index) =>
          violations(items, item, `${at}[${index}]`)
        )
      : []
  }
  if (typeof value !== "object" || value === null) return []
  const entries = Object.entries(value)
  const missing = (schema.required ?? [])
    .filter(key => !Object.hasOwn(value, key))
    .map(key => `${at}.${key} is missing`)
  return missing.concat(
    entries.flatMap(([key, item]) => {
      const pattern = Object.entries(schema.patternProperties ?? {}).find(
        ([regex]) => new RegExp(regex).test(key)
      )
      const extra = schema.additionalProperties
      const rule =
        schema.properties?.[key] ??
        pattern?.[1] ??
        (typeof extra === "object" ? extra : undefined)
      if (rule) return violations(rule, item, `${at}.${key}`)
      return extra === false ? [`${at}.${key} is not documented`] : []
    })
  )
}

const operationOf = (paths: Document["paths"], method: string, url: string) => {
  const path = new URL(url, "http://localhost").pathname
  const template = Object.keys(paths)
    .toSorted((a, b) => Number(a.includes("{")) - Number(b.includes("{")))
    .find(candidate =>
      new RegExp(`^${candidate.replace(/\{\w+\}/g, "[^/]+")}$`).test(path)
    )
  const operation = template
    ? paths[template]?.[method.toLowerCase()]
    : undefined
  return { route: `${method} ${template ?? path}`, operation }
}

type Document = Static<typeof Document>

let document: Document = { paths: {} }
const exercised = new Set<string>()

const documented = () =>
  Object.entries(document.paths).flatMap(([path, operations]) =>
    Object.keys(operations).map(method => `${method.toUpperCase()} ${path}`)
  )

const checked = async (
  method: string,
  url: string,
  body?: unknown,
  session?: string | null
) => {
  const response = await request(method, url, body, session)
  const { route, operation } = operationOf(document.paths, method, url)
  exercised.add(route)
  const answer = operation?.responses[String(response.status)]
  expect(answer, `${route} ${response.status} is documented`).toBeDefined()
  const text = await response.clone().text()
  const content = answer?.content
  if (response.status === 204) expect(text).toBe("")
  else if (Value.Check(JsonContent, content))
    expect(
      violations(content["application/json"].schema, JSON.parse(text)),
      route
    ).toEqual([])
  return response
}

const unknownId = "00000000-0000-4000-8000-000000000000"
let id = ""
let deletedId = ""
let runId = ""
let itemId = ""

const input = workflowInput()
const unknownTrigger = {
  ...input,
  graph: { ...input.graph, trigger: { ...input.graph.trigger, type: "nope" } }
}

const create = async () => ok(await api.workflows.post(workflowInput())).id

beforeAll(async () => {
  document = Value.Parse(
    Document,
    await (await request("GET", "/openapi/json")).json()
  )
  id = await create()
  deletedId = await create()
  const [row] = await db.select().from(workflows).where(eq(workflows.id, id))
  if (row) runId = (await runWorkflow(row, { time: "09:00" })).id
  const [owner] = await db
    .select()
    .from(user)
    .where(eq(user.email, "test@example.com"))
  if (owner)
    itemId =
      (
        await db
          .insert(inbox)
          .values({ userId: owner.id, message: "Review", task: true })
          .returning()
      )[0]?.id ?? ""
})

afterAll(async () => {
  await request("DELETE", `/api/workflows/${id}`)
  if (itemId) await db.delete(inbox).where(eq(inbox.id, itemId))
})

describe("contract", () => {
  it("documents every route", () => {
    const routes = app.routes
      .filter(
        route =>
          route.method !== "OPTIONS" &&
          !route.path.startsWith("/openapi") &&
          !route.path.startsWith("/api/auth")
      )
      .map(route => `${route.method} ${route.path.replace(/:(\w+)/g, "{$1}")}`)
    expect(documented().toSorted()).toEqual(routes.toSorted())
  })

  it.each([
    ["GET", "/about.json", undefined, [200]],
    ["GET", "/api/health", undefined, [200, 503]],
    ["GET", "/api/services", undefined, [200]],
    [
      "POST",
      "/api/services/github/connect",
      { callbackURL: "http://localhost/back" },
      [200, 503]
    ],
    [
      "POST",
      "/api/services/github/connect",
      { callbackURL: "https://evil.example" },
      [400]
    ],
    [
      "POST",
      "/api/services/timer/connect",
      { callbackURL: "http://localhost/back" },
      [400]
    ],
    [
      "POST",
      "/api/services/unknown/connect",
      { callbackURL: "http://localhost/back" },
      [404]
    ],
    ["DELETE", "/api/services/github", undefined, [204]],
    ["DELETE", "/api/services/unknown", undefined, [404]],
    ["GET", "/api/oauth/github/callback?state=forged", undefined, [400]],
    ["GET", "/api/workflows", undefined, [200]],
    ["POST", "/api/workflows", workflowInput(), [201]],
    ["POST", "/api/workflows", unknownTrigger, [422]],
    ["GET", "/api/workflows/:id", undefined, [200]],
    ["GET", "/api/workflows/unknown", undefined, [404]],
    ["GET", `/api/workflows/${unknownId}`, undefined, [404]],
    ["PUT", "/api/workflows/:id", workflowInput(), [200]],
    ["PATCH", "/api/workflows/:id", { enabled: false }, [200]],
    ["DELETE", "/api/workflows/:deleted", undefined, [204]],
    ["DELETE", "/api/workflows/:deleted", undefined, [404]],
    ["GET", "/api/workflows/:id/runs", undefined, [200]],
    ["GET", "/api/runs/:run", undefined, [200]],
    ["GET", "/api/runs/unknown", undefined, [404]],
    ["GET", "/api/inbox", undefined, [200]],
    ["DELETE", "/api/inbox/:item", undefined, [204]],
    ["DELETE", "/api/inbox", undefined, [204]]
  ] as const)("%s %s answers %#", async (method, path, body, expected) => {
    const url = path
      .replace(":id", id)
      .replace(":deleted", deletedId)
      .replace(":run", runId)
      .replace(":item", itemId)
    const response = await checked(method, url, body)
    if (method === "POST" && response.status === 201)
      await request(
        "DELETE",
        `/api/workflows/${Value.Parse(t.Object({ id: t.String() }), await response.clone().json()).id}`
      )
    expect<readonly number[]>(expected).toContain(response.status)
  })

  it.each([
    ["GET", "/api/services"],
    ["GET", "/api/workflows"],
    ["GET", "/api/inbox"],
    ["DELETE", `/api/inbox/${unknownId}`]
  ] as const)("%s %s needs a session", async (method, path) => {
    expect((await checked(method, path, undefined, null)).status).toBe(401)
  })

  it("rejects a malformed workflow", async () => {
    expect((await checked("POST", "/api/workflows", { name: "" })).status).toBe(
      422
    )
  })

  it("exercises every documented operation", () => {
    expect([...exercised].toSorted()).toEqual(documented().toSorted())
  })
})
