const root = `${import.meta.dir}/..`

const run = async (command: string[], cwd: string, env = process.env) => {
  const child = Bun.spawn(command, {
    cwd,
    env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit"
  })
  return await child.exited
}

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
  await Bun.sleep(300)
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
    "--env",
    "POSTGRES_PASSWORD=area",
    "postgres:alpine"
  ])
  if (started.exitCode !== 0)
    throw new Error(
      "Set TEST_DATABASE_URL, or start Docker so the tests get a temporary PostgreSQL"
    )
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

const app = run(["bun", "test", "--only-failures"], `${root}/app`)
const database = process.env.TEST_DATABASE_URL
  ? { url: process.env.TEST_DATABASE_URL, remove: () => {} }
  : await temporaryDatabase()

const env = { ...process.env, TEST_DATABASE_URL: database.url }
const server = await run(
  ["bun", "test", "--only-failures", "--preload", "./tests/setup.ts"],
  `${root}/server`,
  env
)
database.remove()
process.exit(server || (await app))
