import { app } from "./app"
import { migrateDatabase } from "./db/client"
import { startScheduler } from "./hooks/scheduler"
import { failInterruptedRuns } from "./runs/engine"

const port = Number(process.env.PORT ?? 8080)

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
