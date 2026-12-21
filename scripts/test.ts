import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SQL } from "bun"

import { demo, seed } from "./seed"

const root = `${import.meta.dir}/..`

const ready = async (container: string): Promise<boolean> => {
  const check = Bun.spawnSync(
    [
      "docker",
      "exec",
      container,
      "pg_isready",
      "-h",
      "127.0.0.1",
      "-U",
      "postgres"
    ],
    { stdout: "ignore", stderr: "ignore" }
  )
  if (check.exitCode === 0) return true
  const state = Bun.spawnSync(["docker", "inspect", container], {
    stdout: "ignore",
    stderr: "ignore"
  })
  if (state.exitCode !== 0) return false
  await Bun.sleep(100)
  return ready(container)
}

const temporaryDatabase = async () => {
  const started = Bun.spawnSync([
    "docker",
    "run",
    "--detach",
    "--rm",
    "--publish",
    "127.0.0.1::5432",
    "--tmpfs",
    "/var/lib/postgresql",
    "--env",
    "POSTGRES_PASSWORD=area",
    "postgres:alpine",
    "-c",
    "fsync=off",
    "-c",
    "synchronous_commit=off",
    "-c",
    "full_page_writes=off"
  ])
  if (started.exitCode !== 0)
    throw new Error("Start Docker: the tests run on a temporary PostgreSQL")
  const container = started.stdout.toString().trim()
  const remove = () =>
    Bun.spawnSync(["docker", "rm", "-f", container], {
      stdout: "ignore",
      stderr: "ignore"
    })
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
    process.on(signal, () => {
      remove()
      process.exit(130)
    })
  const port = Bun.spawnSync(["docker", "port", container, "5432/tcp"])
    .stdout.toString()
    .trim()
    .split(":")
    .at(-1)
  if (!port || !(await ready(container))) {
    remove()
    throw new Error("The temporary PostgreSQL didn't start")
  }
  return {
    url: `postgres://postgres:area@127.0.0.1:${port}/postgres`,
    remove
  }
}

const run = async (command: string[], cwd: string, env = process.env) => {
  const child = Bun.spawn(command, {
    cwd,
    env,
    stdout: "pipe",
    stderr: "pipe"
  })
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited
  ])
  return { code, output: `${out}${err}` }
}

const counts = (output: string) => ({
  pass: Number(/^\s*(\d+) pass$/m.exec(output)?.[1] ?? 0),
  fail: Number(/^\s*(\d+) fail$/m.exec(output)?.[1] ?? 0)
})

const report = (name: string, results: { code: number; output: string }[]) => {
  for (const result of results)
    if (result.code !== 0) process.stdout.write(result.output)
  const pass = results.reduce(
    (total, result) => total + counts(result.output).pass,
    0
  )
  const fail = results.reduce(
    (total, result) => total + counts(result.output).fail,
    0
  )
  console.log(`${name}: ${pass} pass, ${fail} fail`)
  return results.every(result => result.code === 0)
}

const unitTests = async () => {
  const app = run(["bun", "test", "--only-failures"], `${root}/app`)
  const database = await temporaryDatabase()

  const files = [...new Bun.Glob("tests/*.test.ts").scanSync(`${root}/server`)]
  files.sort((a, b) => a.localeCompare(b))
  const admin = new SQL(database.url)
  const urls = await Promise.all(
    files.map(async (_, index) => {
      await admin.unsafe(`create database file_${index}`)
      const url = new URL(database.url)
      url.pathname = `/file_${index}`
      return url.toString()
    })
  )
  await admin.close()

  const server = await Promise.all(
    files.map((file, index) =>
      run(
        [
          "bun",
          "test",
          "--only-failures",
          "--preload",
          "./tests/setup.ts",
          file
        ],
        `${root}/server`,
        { ...process.env, TEST_DATABASE_URL: urls[index] }
      )
    )
  )

  database.remove()

  const serverOk = report("server", server)
  const appOk = report("app", [await app])
  return serverOk && appOk
}

const api = "http://localhost:8090"
const webPort = 8091

const start = (command: string[], cwd: string) =>
  Bun.spawn(command, {
    cwd,
    env: process.env,
    stdin: "inherit",
    stdout: "inherit",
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

const scan = async (server: Bun.Subprocess, dist: string) => {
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
  if (exported !== 0) return false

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
    [`${root}/node_modules/.bin/playwright`, "test", ...Bun.argv.slice(3)],
    `${root}/app/tests/accessibility`
  ).exited
  await web.stop(true)
  return code === 0
}

const accessibility = async () => {
  const database = await temporaryDatabase()
  const dist = await mkdtemp(join(tmpdir(), "area-accessibility-"))
  const secret = Buffer.alloc(32, 7).toString("base64")
  Object.assign(process.env, {
    DATABASE_URL: database.url,
    PORT: "8090",
    BETTER_AUTH_URL: api,
    BETTER_AUTH_SECRET: secret,
    CONNECTIONS_KEY: secret,
    EXPO_PUBLIC_API_URL: api,
    ACCESSIBILITY_WEB_URL: `http://localhost:${webPort}`,
    ACCESSIBILITY_EMAIL: demo.email,
    ACCESSIBILITY_PASSWORD: demo.password
  })
  const server = start(["bun", "src/index.ts"], `${root}/server`)
  const ok = await scan(server, dist).catch((error: unknown) => {
    console.error(error)
    return false
  })
  server.kill()
  await server.exited
  database.remove()
  await rm(dist, { recursive: true, force: true })
  return ok
}

const ok =
  Bun.argv[2] === "accessibility" ? await accessibility() : await unitTests()
process.exit(ok ? 0 : 1)
