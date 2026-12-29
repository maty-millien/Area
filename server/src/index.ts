import { validateStartupConfig } from "@server/src/config"

const { port } = validateStartupConfig(process.env)
const { app } = await import("@server/src/app")
const { migrateDatabase } = await import("@server/src/db/client")
const { failInterruptedRuns } = await import("@server/src/runs/engine")
const { startScheduler } = await import("@server/src/runs/scheduler")

await migrateDatabase()
await failInterruptedRuns()
const stopScheduler = startScheduler()
app.listen(port)
console.log(`Server on http://localhost:${port}, API reference on /openapi`)

const shutdown = async () => {
  await app.stop()
  await stopScheduler()
  process.exit(0)
}

for (const signal of ["SIGTERM", "SIGINT"] as const)
  process.on(signal, () => void shutdown())
