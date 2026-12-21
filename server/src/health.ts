import { credentials, providers } from "@server/src/connections/providers"
import { db } from "@server/src/db/client"
import { TimedOut, withTimeout } from "@server/src/runs/engine"
import { isSchedulerHealthy } from "@server/src/runs/scheduler"
import { sql } from "drizzle-orm"
import { Elysia, t } from "elysia"

export type Check = () => Promise<void> | void

const timeoutMs = 800

const Dependency = t.Object({
  status: t.Union([t.Literal("up"), t.Literal("down")]),
  error: t.Optional(t.String())
})

const Health = t.Object({
  status: t.Union([t.Literal("up"), t.Literal("down")]),
  checks: t.Record(t.String(), Dependency)
})

const probe = async (check: Check) => {
  try {
    await withTimeout(async () => {
      await check()
    }, timeoutMs)
    return { status: "up" as const }
  } catch (error) {
    return {
      status: "down" as const,
      error: error instanceof TimedOut ? "Timed out" : "Unavailable"
    }
  }
}

const provider =
  (id: "google" | "github" | "discord"): Check =>
  async () => {
    if (!credentials(id)) throw new Error("not configured")
    const response = await fetch(providers[id].tokenUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (response.status >= 500) throw new Error("unavailable")
  }

export const defaultChecks: Record<string, Check> = {
  database: async () => {
    await db.execute(sql`select 1`)
  },
  google: provider("google"),
  github: provider("github"),
  discord: provider("discord"),
  scheduler: () => {
    if (!isSchedulerHealthy()) throw new Error("stalled")
  }
}

export const healthRoutes = (checks: Record<string, Check> = defaultChecks) =>
  new Elysia().get(
    "/health",
    async ({ status }) => {
      const results = await Promise.all(
        Object.entries(checks).map(
          async ([name, check]) => [name, await probe(check)] as const
        )
      )
      const up = results.every(([, result]) => result.status === "up")
      const body = {
        status: up ? ("up" as const) : ("down" as const),
        checks: Object.fromEntries(results)
      }
      return up ? body : status(503, body)
    },
    {
      response: { 200: Health, 503: Health },
      detail: { tags: ["System"], summary: "Dependency health" }
    }
  )

export const health = healthRoutes()
