import { describe, expect, it } from "bun:test"

import { type Check, defaultChecks, healthRoutes } from "../src/health/routes"

const call = async (checks: Record<string, Check>) => {
  const started = performance.now()
  const response = await healthRoutes(checks).handle(
    new Request("http://localhost/health")
  )
  return {
    status: response.status,
    text: await response.text(),
    elapsed: performance.now() - started
  }
}

const up: Check = () => {}

describe("health", () => {
  it("reports up when every dependency is up", async () => {
    const { status, text } = await call({ database: up, scheduler: up })
    expect(status).toBe(200)
    expect(JSON.parse(text)).toEqual({
      status: "up",
      checks: { database: { status: "up" }, scheduler: { status: "up" } }
    })
  })

  it("names the failing dependency without leaking details", async () => {
    const { status, text } = await call({
      database: () => {
        throw new Error("postgres://admin:hunter2@db:5432/area refused")
      },
      github: up
    })
    expect(status).toBe(503)
    expect(JSON.parse(text)).toEqual({
      status: "down",
      checks: {
        database: { status: "down", error: "Unavailable" },
        github: { status: "up" }
      }
    })
    expect(text).not.toContain("hunter2")
    expect(text).not.toContain("postgres://")
  })

  it("answers within one second when a dependency hangs", async () => {
    const { status, text, elapsed } = await call({
      google: () => new Promise(() => {}),
      database: up
    })
    expect(elapsed).toBeLessThan(1000)
    expect(status).toBe(503)
    expect(JSON.parse(text)).toMatchObject({
      checks: { google: { status: "down", error: "Timed out" } }
    })
  })

  it("reaches the real database", async () => {
    const { database } = defaultChecks
    if (!database) throw new Error("Missing database check")
    expect((await call({ database })).status).toBe(200)
  })
})
