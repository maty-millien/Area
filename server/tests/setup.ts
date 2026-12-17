console.log = () => {}
console.error = () => {}

const url = process.env.TEST_DATABASE_URL
if (!url)
  throw new Error("Set TEST_DATABASE_URL to a database the tests can write to")
process.env.DATABASE_URL = url
process.env.BETTER_AUTH_URL = "http://localhost"
process.env.BETTER_AUTH_SECRET = "test-secret-that-is-at-least-32-characters"
process.env.CONNECTIONS_KEY = Buffer.alloc(32, 7).toString("base64")

const { migrateDatabase } = await import("../src/db/client")
await migrateDatabase()
