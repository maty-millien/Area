import type {
  Failure,
  RunStatus,
  Step as RunStep
} from "../server/src/runs/schemas"
import type { WorkflowInput } from "../server/src/workflows/schemas"

export const demo = { email: "demo@area.example", password: "area-demo-2026" }

const localTime = {
  id: "local",
  type: "timer.local_time",
  params: { timestamp: "{{ trigger.time }}", timeZone: "Europe/Paris" }
}
const notify = (id: string, message: string) => ({
  id,
  type: "inbox.notify",
  params: { message }
})
const everyMinutes = (minutes: number) => ({
  id: "trigger",
  type: "timer.every_n_minutes",
  params: { minutes }
})

type Example = typeof WorkflowInput.static & { enabled: boolean }

const examples: Example[] = [
  {
    name: "Rappel de pause",
    enabled: true,
    graph: {
      trigger: everyMinutes(30),
      steps: [localTime],
      condition: {
        left: "{{ local.weekday }}",
        operator: "contains",
        right: "day",
        ifTrue: [
          {
            id: "task",
            type: "inbox.create_task",
            params: {
              message: "Faire une pause de 5 minutes ({{ local.time }})"
            }
          },
          notify("receipt", "Rappel de pause ajouté pour {{ local.time }}")
        ],
        ifFalse: [
          notify("unexpected", "Jour non reconnu : {{ local.weekday }}")
        ]
      }
    }
  },
  {
    name: "Météo de Montpellier",
    enabled: true,
    graph: {
      trigger: everyMinutes(15),
      steps: [
        localTime,
        {
          id: "forecast",
          type: "weather.current",
          params: { latitude: 43.61, longitude: 3.88 }
        }
      ],
      condition: {
        left: "{{ forecast.temperature }}",
        operator: "contains",
        right: "-",
        ifTrue: [
          notify(
            "frost",
            "Risque de gel à Montpellier : {{ forecast.temperature }} °C à {{ local.time }}."
          )
        ],
        ifFalse: [
          notify(
            "report",
            "Montpellier : {{ forecast.temperature }} °C à {{ local.time }}."
          )
        ]
      }
    }
  },
  {
    name: "Jours fériés",
    enabled: true,
    graph: {
      trigger: {
        id: "trigger",
        type: "ical.event_starts_soon",
        params: {
          url: "https://etalab.github.io/jours-feries-france-data/ics/jours_feries_metropole.ics",
          minutes: 1440
        }
      },
      steps: [
        {
          id: "task",
          type: "inbox.create_task",
          params: { message: "Demain, jour férié : {{ trigger.title }}" }
        }
      ]
    }
  },
  {
    name: "CI cassée sur main",
    enabled: false,
    graph: {
      trigger: {
        id: "trigger",
        type: "github.workflow_run_failed",
        params: { repository: "maty-millien/Area" }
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
              repository: "maty-millien/Area",
              title: "CI cassée sur {{ trigger.branch }}",
              body: "{{ trigger.run_url }}"
            }
          },
          {
            id: "notify",
            type: "discord.post_message",
            params: {
              channelId: "123456789012345678",
              content: "Nouvelle issue : {{ issue.issue_url }}"
            }
          }
        ],
        ifFalse: []
      }
    }
  }
]

type Saved = { id: string; name: string; graph: unknown }

const isSaved = (value: unknown): value is Saved =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  "name" in value &&
  typeof value.name === "string" &&
  "graph" in value

const minutesAgo = (minutes: number, slot = 1) =>
  new Date(
    Math.floor((Date.now() - minutes * 60_000) / (slot * 60_000)) *
      slot *
      60_000
  )

const parisTime = (date: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date)

type Planned = {
  nodeId: string
  ms: number
  branch?: "true" | "false"
  error?: string
}

const history = (workflowId: string, startedAt: Date, planned: Planned[]) => {
  let clock = startedAt.getTime() + 40
  const steps: RunStep[] = planned.map(({ nodeId, ms, branch, error }) => {
    const start = new Date(clock).toISOString()
    clock += ms
    const finishedAt = new Date(clock).toISOString()
    return error
      ? { nodeId, status: "failed", startedAt: start, finishedAt, error }
      : { nodeId, status: "succeeded", startedAt: start, finishedAt, branch }
  })
  const failed = planned.find(step => step.error)
  const status: RunStatus = failed ? "failed" : "succeeded"
  const failure: Failure | null = failed
    ? { nodeId: failed.nodeId, missingKey: null, message: failed.error ?? "" }
    : null
  return {
    workflowId,
    status,
    startedAt,
    finishedAt: new Date(clock),
    steps,
    failure
  }
}

type Db = Awaited<typeof import("../server/src/db/client")>["db"]

const seedHistory = async (
  db: Db,
  userId: string,
  ids: Map<string, string>
) => {
  const pause = ids.get("Rappel de pause")
  const weather = ids.get("Météo de Montpellier")
  const ci = ids.get("CI cassée sur main")
  const runs: ReturnType<typeof history>[] = []
  const items: { message: string; task: boolean; at: Date }[] = []
  if (pause)
    for (const back of [30, 60, 90]) {
      const at = minutesAgo(back, 30)
      runs.push(
        history(pause, at, [
          { nodeId: "local", ms: 2 },
          { nodeId: "condition", ms: 0, branch: "true" },
          { nodeId: "task", ms: 9 },
          { nodeId: "receipt", ms: 7 }
        ])
      )
      items.push(
        {
          message: `Faire une pause de 5 minutes (${parisTime(at)})`,
          task: true,
          at
        },
        {
          message: `Rappel de pause ajouté pour ${parisTime(at)}`,
          task: false,
          at
        }
      )
    }
  if (weather)
    for (const [back, temperature] of [
      [15, "9.8"],
      [30, "10.1"],
      [45, "10.4"]
    ] as const) {
      const at = minutesAgo(back, 15)
      runs.push(
        history(weather, at, [
          { nodeId: "local", ms: 2 },
          { nodeId: "forecast", ms: 214 },
          { nodeId: "condition", ms: 0, branch: "false" },
          { nodeId: "report", ms: 8 }
        ])
      )
      items.push({
        message: `Montpellier : ${temperature} °C à ${parisTime(at)}.`,
        task: false,
        at
      })
    }
  if (ci)
    runs.push(
      history(ci, minutesAgo(42), [
        { nodeId: "condition", ms: 0, branch: "true" },
        { nodeId: "issue", ms: 380, error: "Connect GitHub first" }
      ])
    )
  const { inbox, runs: table } = await import("../server/src/db/schema")
  if (runs.length > 0) await db.insert(table).values(runs)
  if (items.length > 0)
    await db.insert(inbox).values(
      items.map(({ message, task, at }) => ({
        userId,
        message,
        task,
        createdAt: at
      }))
    )
}

export const seed = async () => {
  process.env.BREVO_API_KEY = ""
  process.env.BREVO_EMAIL_SENDER = ""
  const { app } = await import("../server/src/app")
  const { auth } = await import("../server/src/auth")
  const { db } = await import("../server/src/db/client")
  const sql = db.$client
  const { email, password } = demo

  const [account] = await sql`select id from "user" where email = ${email}`
  if (!account) {
    await auth.api.signUpEmail({ body: { name: "AREA Demo", email, password } })
    await sql`update "user" set email_verified = true where email = ${email}`
  }

  const session = await auth.api.signInEmail({
    body: { email, password },
    asResponse: true
  })
  const cookie = session.headers.get("set-cookie")?.split(";")[0]
  if (!session.ok || !cookie)
    throw new Error(
      `${email} could not sign in, delete the account to reset it`
    )

  const call = (method: string, path: string, body?: unknown) =>
    app.handle(
      new Request(`${process.env.BETTER_AUTH_URL}/api/workflows${path}`, {
        method,
        headers: { cookie, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body)
      })
    )

  const listed: unknown = await (await call("GET", "")).json()
  if (!Array.isArray(listed)) throw new Error("Could not list the workflows")
  const existing = listed.filter(isSaved)
  const saved = await Promise.all(
    examples.map(async ({ name, graph }) => {
      const current = existing.find(item => item.name === name)
      if (current && Bun.deepEquals(current.graph, graph))
        return [name, current.id] as const
      const response = current
        ? await call("PUT", `/${current.id}`, { name, graph })
        : await call("POST", "", { name, graph })
      const body: unknown = await response.json()
      if (!response.ok || !isSaved(body)) throw new Error(JSON.stringify(body))
      return [name, body.id] as const
    })
  )
  const ids = new Map(saved)

  const [owner] = await sql<
    { id: string }[]
  >`select id from "user" where email = ${email}`
  if (!owner) throw new Error("The demo account is missing")
  const [{ count }] = await sql<{ count: number }[]>`
    select count(*)::int as count from runs join workflows on workflows.id = runs.workflow_id
    where workflows.user_id = ${owner.id}`
  if (count === 0) {
    await seedHistory(db, owner.id, ids)
    const enabled = examples
      .filter(example => example.enabled)
      .flatMap(example => ids.get(example.name) ?? [])
    if (enabled.length > 0)
      await sql`update workflows set enabled = true, baseline_pending = false where id = any(${`{${enabled.join(",")}}`}::uuid[])`
  }
  await sql.end()
}
