import { SQL } from "bun"

import { temporaryDatabase } from "./database"

const root = `${import.meta.dir}/..`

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
      ["bun", "test", "--only-failures", "--preload", "./tests/setup.ts", file],
      `${root}/server`,
      { ...process.env, TEST_DATABASE_URL: urls[index] }
    )
  )
)

database.remove()

const serverOk = report("server", server)
const appOk = report("app", [await app])
process.exit(serverOk && appOk ? 0 : 1)
