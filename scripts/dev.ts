import { randomBytes } from "node:crypto"

import { demo, seed } from "./seed"

const root = `${import.meta.dir}/..`
const database = "area-db"
const api = "http://localhost:8080"

const secret = () => randomBytes(32).toString("base64")
Object.assign(process.env, {
  DATABASE_URL: "postgres://postgres:area@localhost:5432/postgres",
  BETTER_AUTH_URL: api,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET || secret(),
  CONNECTIONS_KEY: process.env.CONNECTIONS_KEY || secret(),
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL || api
})

const banner = () => {
  const lines = [
    "AREA is ready",
    "",
    "Web       http://localhost:8081",
    "API       http://localhost:8080/openapi",
    `E-mail    ${demo.email}`,
    `Password  ${demo.password}`
  ]
  const width = Math.max(...lines.map(line => line.length)) + 4
  const edge = "─".repeat(width)
  console.log(
    [
      "",
      `╭${edge}╮`,
      ...lines.map(line => `│  ${line.padEnd(width - 2)}│`),
      `╰${edge}╯`,
      ""
    ].join("\n")
  )
}

const children: Bun.Subprocess[] = []
let stopping = false

const stop = async (code = 0) => {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill()
  await Promise.race([
    Promise.all(children.map(child => child.exited)),
    Bun.sleep(3000)
  ])
  for (const child of children) if (child.exitCode === null) child.kill(9)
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

const running = Bun.spawnSync([
  "docker",
  "ps",
  "--quiet",
  "--filter",
  `name=^${database}$`
])
  .stdout.toString()
  .trim()
if (running) {
  console.error(
    "bun run dev is already running in another terminal: stop it with Ctrl+C first"
  )
  process.exit(1)
}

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
const expo = start(
  [`${root}/node_modules/.bin/expo`, "start"],
  `${root}/app`,
  true
)

const apiReady = await ready(
  () =>
    fetch(`${api}/about.json`).then(
      response => response.ok,
      () => false
    ),
  () => server.exitCode === null
)
if (apiReady)
  await seed().catch((error: unknown) =>
    console.error(
      `The demo data couldn't be created: ${error instanceof Error ? error.message : String(error)}`
    )
  )

if (
  await ready(
    () =>
      fetch("http://localhost:8081").then(
        response => response.ok,
        () => false
      ),
    () => expo.exitCode === null
  )
)
  banner()

await Promise.race([expo.exited, server.exited])
await stop()
