import { afterAll, beforeAll, describe, expect, it } from "bun:test"

import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

import { app } from "../src/app"
import { api, ok, request, workflowInput } from "./request"

const unknownId = "00000000-0000-4000-8000-000000000000"
let id = ""
let deletedId = ""
let runId = ""

const create = async () => ok(await api.workflows.post(workflowInput())).id

beforeAll(async () => {
  id = await create()
  deletedId = await create()
  const { runWorkflow } = await import("../src/runs/engine")
  const { workflows } = await import("../src/db/schema")
  const { db } = await import("../src/db/client")
  const { eq } = await import("drizzle-orm")
  const [row] = await db.select().from(workflows).where(eq(workflows.id, id))
  if (row) runId = (await runWorkflow(row, { time: "09:00" })).id
})

afterAll(() => request("DELETE", `/api/workflows/${id}`))

describe("contract", () => {
  it("documents every route", async () => {
    const served = Value.Parse(
      t.Object({
        paths: t.Record(t.String(), t.Record(t.String(), t.Unknown()))
      }),
      await (await request("GET", "/openapi/json")).json()
    )
    const documented = Object.entries(served.paths).flatMap(
      ([path, operations]) =>
        Object.keys(operations).map(method => `${method.toUpperCase()} ${path}`)
    )
    const routes = app.routes
      .filter(
        route =>
          route.method !== "OPTIONS" &&
          !route.path.startsWith("/openapi") &&
          !route.path.startsWith("/api/auth")
      )
      .map(route => `${route.method} ${route.path.replace(/:(\w+)/g, "{$1}")}`)
    expect(documented.toSorted()).toEqual(routes.toSorted())
  })

  it.each([
    ["GET", "/about.json", undefined, 200],
    ["GET", "/api/services", undefined, 200],
    ["DELETE", "/api/services/github", undefined, 204],
    ["GET", "/api/workflows", undefined, 200],
    ["POST", "/api/workflows", workflowInput(), 201],
    ["GET", "/api/workflows/:id", undefined, 200],
    ["GET", "/api/workflows/unknown", undefined, 404],
    ["GET", `/api/workflows/${unknownId}`, undefined, 404],
    ["PUT", "/api/workflows/:id", workflowInput(), 200],
    ["PATCH", "/api/workflows/:id", { enabled: false }, 200],
    ["DELETE", "/api/workflows/:deleted", undefined, 204],
    ["DELETE", "/api/workflows/:deleted", undefined, 404],
    ["GET", "/api/workflows/:id/runs", undefined, 200],
    ["GET", "/api/runs/:run", undefined, 200],
    ["GET", "/api/runs/unknown", undefined, 404]
  ] as const)("%s %s answers %#", async (method, path, body, expected) => {
    const url = path
      .replace(":id", id)
      .replace(":deleted", deletedId)
      .replace(":run", runId)
    const response = await request(method, url, body)
    if (method === "POST")
      await request(
        "DELETE",
        `/api/workflows/${Value.Parse(t.Object({ id: t.String() }), await response.clone().json()).id}`
      )
    expect(response.status).toBe(expected)
  })

  it("rejects a malformed workflow", async () => {
    expect((await request("POST", "/api/workflows", { name: "" })).status).toBe(
      422
    )
  })
})
