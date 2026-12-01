import { app } from "./app"
import { migrateDatabase } from "./db/client"
import { failInterruptedRuns } from "./runs/engine"

const port = Number(process.env.PORT ?? 8080)

await migrateDatabase()
await failInterruptedRuns()
app.listen(port)
console.log(`Server on http://localhost:${port}, API reference on /openapi`)
