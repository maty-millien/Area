import { sql } from "drizzle-orm"
import { Elysia, t } from "elysia"

import { credentials, providers } from "../connections/providers"
import { db } from "../db/client"
import { isSchedulerHealthy } from "../hooks/scheduler"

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
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.resolve().then(check),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs)
      })
    ])
    return { status: "up" as const }
  } catch (error) {
    const timedOut = error instanceof Error && error.message === "timeout"
    return {
      status: "down" as const,
      error: timedOut ? "Timed out" : "Unavailable"
    }
  } finally {
    clearTimeout(timer)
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
