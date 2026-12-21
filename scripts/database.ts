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

export const temporaryDatabase = async () => {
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
