import { randomBytes } from "node:crypto"

import type { WorkflowInput } from "../server/src/workflows/schemas"

const root = `${import.meta.dir}/..`
const database = "area-db"
const api = "http://localhost:8080"
const demo = { email: "demo@area.example", password: "area-demo-2026" }

const secret = () => randomBytes(32).toString("base64")
Object.assign(process.env, {
  DATABASE_URL: "postgres://postgres:area@localhost:5432/postgres",
  BETTER_AUTH_URL: api,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || secret(),
  CONNECTIONS_KEY: process.env.CONNECTIONS_KEY || secret(),
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL || api
})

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

const seed = async () => {
  const { app } = await import("../server/src/app")
  const { auth } = await import("../server/src/auth")
  const { db } = await import("../server/src/db/client")
  const { email, password } = demo

  const [account] =
    await db.$client`select 1 from "user" where email = ${email}`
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
    throw new Error(
      `${email} could not sign in, delete the account to reset it`
    )

  const call = (method: string, path: string, body?: unknown) =>
    app.handle(
      new Request(`${api}/api/workflows${path}`, {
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
  await db.$client.end()
}

const children: Bun.Subprocess[] = []
let stopping = false

const stop = async (code = 0) => {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill()
  await Promise.all(children.map(child => child.exited))
  Bun.spawnSync(["docker", "rm", "-f", database], {
    stdout: "ignore",
    stderr: "ignore"
  })
  process.exit(code)
}

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
  process.on(signal, () => void stop())

const start = (command: string[], cwd: string, interactive = false) => {
  const child = Bun.spawn(command, {
    cwd,
    env: process.env,
    stdin: interactive ? "inherit" : "ignore",
    stdout: "inherit",
    stderr: "inherit"
  })
  children.push(child)
  return child
}

const ready = async (
  check: () => Promise<boolean>,
  alive: () => boolean
): Promise<boolean> => {
  if (await check()) return true
  if (!alive()) return false
  await Bun.sleep(500)
  return ready(check, alive)
}

Bun.spawnSync(["docker", "rm", "-f", database], {
  stdout: "ignore",
  stderr: "ignore"
})
const postgres = Bun.spawn(
  [
    "docker",
    "run",
    "--rm",
    "--name",
    database,
    "-p",
    "5432:5432",
    "-e",
    "POSTGRES_PASSWORD=area",
    "-v",
    `${database}:/var/lib/postgresql`,
    "postgres:latest"
  ],
  { stdin: "ignore", stdout: "ignore", stderr: "ignore" }
)
children.push(postgres)
console.log("Starting PostgreSQL on localhost:5432")
const databaseReady = await ready(
  async () =>
    (await Bun.spawn(
      [
        "docker",
        "exec",
        database,
        "pg_isready",
        "-h",
        "127.0.0.1",
        "-U",
        "postgres"
      ],
      { stdout: "ignore", stderr: "ignore" }
    ).exited) === 0,
  () => postgres.exitCode === null
)
if (!databaseReady) {
  console.error(
    "PostgreSQL didn't start: is Docker running and port 5432 free?"
  )
  await stop(1)
}

const server = start(["bun", "--watch", "src/index.ts"], `${root}/server`)
const expo = start(["node_modules/.bin/expo", "start"], `${root}/app`, true)

const apiReady = await ready(
  () =>
    fetch(`${api}/about.json`).then(
      response => response.ok,
      () => false
    ),
  () => server.exitCode === null
)
if (apiReady)
  await seed().then(
    () => console.log(`Demo account: ${demo.email} / ${demo.password}`),
    (error: unknown) =>
      console.error(
        `The demo account couldn't be created: ${error instanceof Error ? error.message : String(error)}`
      )
  )

await Promise.race([expo.exited, server.exited])
await stop()
