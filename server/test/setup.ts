import { migrateDatabase } from "../src/db/client"

if (!process.env.DATABASE_URL)
  throw new Error("Set DATABASE_URL to a database the tests can write to")

await migrateDatabase()
