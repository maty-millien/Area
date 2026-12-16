import { app } from "../server/src/app"
import { auth } from "../server/src/auth"
import { db } from "../server/src/db/client"
import type { WorkflowInput } from "../server/src/workflows/schemas"

const email = "demo@area.example"
const password = "area-demo-2026"

const trigger = {
  id: "trigger",
  type: "timer.every_n_minutes",
  params: { minutes: 1 }
}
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

const examples: (typeof WorkflowInput.static)[] = [
  {
    name: "Rappel de pause",
    graph: {
      trigger,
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
    graph: {
      trigger,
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

const [account] = await db.$client`select 1 from "user" where email = ${email}`
if (!account) {
  await auth.api.signUpEmail({ body: { name: "AREA Demo", email, password } })
  await db.$client`update "user" set email_verified = true where email = ${email}`
}

const session = await auth.api.signInEmail({
  body: { email, password },
  asResponse: true
})
const cookie = session.headers.get("set-cookie")?.split(";")[0]
if (!session.ok || !cookie)
  throw new Error(`${email} could not sign in, delete the account to reset it`)

const call = (method: string, path: string, body?: unknown) =>
  app.handle(
    new Request(`http://localhost/api/workflows${path}`, {
      method,
      headers: { cookie, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  )

const listed: unknown = await (await call("GET", "")).json()
if (!Array.isArray(listed)) throw new Error("Could not list the workflows")
const existing = listed.filter(isSaved)

const responses = await Promise.all(
  examples.map(async example => {
    const current = existing.find(item => item.name === example.name)
    if (!current) return await call("POST", "", example)
    if (Bun.deepEquals(current.graph, example.graph)) return null
    return await call("PUT", `/${current.id}`, example)
  })
)
const failed = responses.find(response => response && !response.ok)
if (failed) throw new Error(await failed.text())

console.log(`Demo account: ${email} / ${password}`)
process.exit(0)
