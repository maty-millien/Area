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
const compose = (...args: string[]) => {
  const result = Bun.spawnSync(
    [
      "docker",
      "compose",
      "-f",
      "docker-compose.yml",
      "--env-file",
      file,
      "-p",
      "area-demo",
      ...args
    ],
    {
      env: {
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
      },
      stderr: "inherit",
      stdout: args[0] === "logs" ? "pipe" : "inherit"
    }
  )
  if (!result.success) throw new Error("Docker Compose failed")
  return result.stdout?.toString() ?? ""
}

if (process.argv.includes("--stop")) {
  compose("stop")
  process.exit(0)
}

compose(
  "up",
  "--build",
  "--wait",
  "--wait-timeout",
  "120",
  "db",
  "server",
  "web"
)
const email = "demo@area.example"
const password = values.DEMO_PASSWORD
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
  const logs = compose("logs", "--no-color", "server")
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
const examples: (typeof WorkflowInput.static)[] = [
  {
    name: "01 · Rappel de pause",
    graph: {
      trigger,
      steps: [],
      condition: {
        left: "{{ trigger.time }}",
        operator: "contains",
        right: "T",
        ifTrue: [
          {
            id: "task",
            type: "inbox.create_task",
            params: {
              message: "Faire une pause de 5 minutes à {{ trigger.time }}"
            }
          },
          notify("receipt", "Rappel créé : {{ task.id }}")
        ],
        ifFalse: [
          notify("unexpected", "Heure non reconnue : {{ trigger.time }}")
        ]
      }
    }
  },
  {
    name: "02 · Météo de Montpellier",
    graph: {
      trigger,
      steps: [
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
            "Risque de gel : {{ forecast.temperature }} °C à Montpellier."
          )
        ],
        ifFalse: [
          notify(
            "report",
            "Montpellier : {{ forecast.temperature }} °C à {{ trigger.time }}."
          )
        ]
      }
    }
  }
]
const existing = await api.workflows.get()
if (existing.error) throw new Error("Could not list workflows")
await Promise.all(
  examples
    .filter(example => !existing.data.some(item => item.name === example.name))
    .map(async example => {
      const result = await api.workflows.post(example)
      if (result.error) throw new Error(JSON.stringify(result.error.value))
    })
)
console.log(`${origin}\n${email}\n${password}\nStop: bun run demo --stop`)
