import { randomBytes } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

import { treaty } from "@elysiajs/eden"

import type { App } from "../src/app"
import type { WorkflowInput } from "../src/workflows/schemas"

const origin = "http://localhost:18081"
const file = ".env.demo"
const secret = () => randomBytes(24).toString("hex")
if (!(await Bun.file(file).exists()))
  writeFileSync(
    file,
    [
      `POSTGRES_PASSWORD=${secret()}`,
      `AREA_DB_PASSWORD=${secret()}`,
      `BETTER_AUTH_SECRET=${secret()}`,
      `CONNECTIONS_KEY=${randomBytes(32).toString("base64")}`,
      `DEMO_PASSWORD=${secret().slice(0, 16)}`
    ].join("\n"),
    { flag: "wx", mode: 0o600 }
  )

const values = Object.fromEntries(
  readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map(line => {
      const index = line.indexOf("=")
      return [line.slice(0, index), line.slice(index + 1)]
    })
)
const command = [
  "docker",
  "compose",
  "-f",
  "docker-compose.yml",
  "--env-file",
  file,
  "-p",
  "area-demo"
]
const env = {
  ...process.env,
  ...values,
  AREA_DOMAIN: ":80",
  AREA_WEB_PORT: "127.0.0.1:18081",
  AREA_API_PORT: "18080",
  AREA_WEB_HTTPS_PORT: "127.0.0.1:18443",
  BETTER_AUTH_URL: origin,
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  DISCORD_CLIENT_ID: "",
  DISCORD_CLIENT_SECRET: "",
  DISCORD_BOT_TOKEN: ""
}

let stopping = false
const stop = () => {
  if (stopping) return
  stopping = true
  console.log("\nStopping the demo, the data is kept")
  Bun.spawnSync([...command, "stop"], {
    env,
    stdout: "inherit",
    stderr: "inherit"
  })
  process.exit(0)
}

const compose = async (args: string[], capture = false) => {
  const child = Bun.spawn([...command, ...args], {
    env,
    stdin: "ignore",
    stdout: capture ? "pipe" : "inherit",
    stderr: "inherit"
  })
  const output = capture ? await new Response(child.stdout).text() : ""
  const code = await child.exited
  if (stopping) await new Promise(() => {})
  if (code !== 0) throw new Error(`docker compose ${args[0]} failed`)
  return output
}

if (process.argv.includes("--stop")) stop()

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
  process.on(signal, stop)

try {
  await compose([
    "up",
    "--build",
    "--wait",
    "--wait-timeout",
    "120",
    "db",
    "server",
    "web"
  ])
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  stop()
}
const email = "demo@area.example"
const password = values.DEMO_PASSWORD ?? ""
const trigger = {
  id: "trigger",
  type: "timer.every_n_minutes",
  params: { minutes: 1 }
}
const notify = (id: string, message: string) => ({
  id,
  type: "inbox.notify",
  params: { message }
})
const localTime = {
  id: "local",
  type: "timer.local_time",
  params: { timestamp: "{{ trigger.time }}", timeZone: "Europe/Paris" }
}

const provision = async () => {
  if (!password) throw new Error("Missing DEMO_PASSWORD in .env.demo")
  const auth = (path: string) =>
    fetch(`${origin}/api/auth/${path}/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ email, password, name: "AREA Demo" })
    })
  let response = await auth("sign-in")
  if (!response.ok) {
    const signup = await auth("sign-up")
    if (!signup.ok && signup.status !== 422)
      throw new Error(`Sign-up: ${signup.status}`)
    const logs = await compose(["logs", "--no-color", "server"], true)
    const link = logs.split(`Confirm ${email}: `).at(-1)?.split(/\s/)[0]
    if (!link?.startsWith(`${origin}/api/auth/verify-email?`))
      throw new Error("Missing local verification link")
    const verification = await fetch(link, { redirect: "manual" })
    if (verification.status >= 400) throw new Error("Verification failed")
    response = await auth("sign-in")
  }
  const cookie = response.headers.get("set-cookie")?.split(";")[0]
  if (!cookie || !response.ok) throw new Error(`Sign-in: ${response.status}`)
  const { api } = treaty<App>(origin, { headers: { cookie, origin } })
  const examples: (typeof WorkflowInput.static)[] = [
    {
      name: "01 · Rappel de pause",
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
      name: "02 · Météo de Montpellier",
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
  const existing = await api.workflows.get()
  if (existing.error) throw new Error("Could not list workflows")
  await Promise.all(
    examples.map(async example => {
      const current = existing.data.find(item => item.name === example.name)
      if (current && Bun.deepEquals(current.graph, example.graph)) return
      const result = current
        ? await api.workflows({ id: current.id }).put(example)
        : await api.workflows.post(example)
      if (result.error) throw new Error(JSON.stringify(result.error.value))
    })
  )
}

try {
  await provision()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  stop()
}

console.log(
  `\nAREA demo: ${origin}\nE-mail: ${email}\nPassword: ${password}\nPress Ctrl+C to stop\n`
)
await compose(["logs", "--follow", "--tail", "0", "server", "web"]).catch(
  () => {}
)
stop()
