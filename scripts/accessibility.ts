import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { temporaryDatabase } from "./database"
import { demo, seed } from "./seed"

const root = `${import.meta.dir}/..`
const api = "http://localhost:8090"
const webPort = 8091

const database = await temporaryDatabase()
const directory = await mkdtemp(join(tmpdir(), "area-accessibility-"))
const dist = join(directory, "web")
const serverLog = join(directory, "server.log")
const secret = Buffer.alloc(32, 7).toString("base64")
Object.assign(process.env, {
  DATABASE_URL: database.url,
  PORT: "8090",
  BETTER_AUTH_URL: api,
  BETTER_AUTH_SECRET: secret,
  CONNECTIONS_KEY: secret,
  BREVO_API_KEY: "",
  BREVO_EMAIL_SENDER: "",
  EXPO_PUBLIC_API_URL: api,
  ACCESSIBILITY_WEB_URL: `http://localhost:${webPort}`,
  ACCESSIBILITY_EMAIL: demo.email,
  ACCESSIBILITY_PASSWORD: demo.password,
  ACCESSIBILITY_SERVER_LOG: serverLog
})

const start = (
  command: string[],
  cwd: string,
  stdout: "inherit" | Bun.BunFile = "inherit"
) =>
  Bun.spawn(command, {
    cwd,
    env: process.env,
    stdin: "inherit",
    stdout,
    stderr: "inherit"
  })

const answers = async (server: Bun.Subprocess): Promise<boolean> => {
  if (server.exitCode !== null) return false
  const ok = await fetch(`${api}/about.json`).then(
    response => response.ok,
    () => false
  )
  if (ok) return true
  await Bun.sleep(300)
  return answers(server)
}

const main = async (server: Bun.Subprocess) => {
  if (!(await answers(server))) throw new Error("The server didn't start")
  await seed()

  const exported = await start(
    [
      `${root}/node_modules/.bin/expo`,
      "export",
      "--clear",
      "--output-dir",
      dist
    ],
    `${root}/app`
  ).exited
  if (exported !== 0) return exported

  const web = Bun.serve({
    port: webPort,
    fetch: async request => {
      const file = Bun.file(join(dist, new URL(request.url).pathname))
      return new Response(
        (await file.exists()) ? file : Bun.file(join(dist, "index.html"))
      )
    }
  })
  const code = await start(
    [`${root}/node_modules/.bin/playwright`, "test", ...Bun.argv.slice(2)],
    `${root}/app/tests/accessibility`
  ).exited
  await web.stop(true)
  return code
}

const server = start(
  ["bun", "src/index.ts"],
  `${root}/server`,
  Bun.file(serverLog)
)
const code = await main(server).catch((error: unknown) => {
  console.error(error)
  return 1
})
server.kill()
await server.exited
database.remove()
await rm(directory, { recursive: true, force: true })
process.exit(code)
