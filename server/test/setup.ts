const url = process.env.TEST_DATABASE_URL
if (!url)
  throw new Error("Set TEST_DATABASE_URL to a database the tests can write to")
process.env.DATABASE_URL = url

const { migrateDatabase } = await import("../src/db/client")
await migrateDatabase()

export {}
