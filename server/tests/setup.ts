console.log = () => {}
console.error = () => {}

const url = process.env.TEST_DATABASE_URL
if (!url) throw new Error("Run the server tests with bun run test")
process.env.DATABASE_URL = url
process.env.AZURE_EMAIL_CONNECTION_STRING = ""
process.env.AZURE_EMAIL_SENDER = ""
process.env.BETTER_AUTH_URL = "http://localhost"
process.env.BETTER_AUTH_SECRET = "test-secret-that-is-at-least-32-characters"
process.env.CONNECTIONS_KEY = Buffer.alloc(32, 7).toString("base64")

const { migrateDatabase } = await import("@/src/db/client")
await migrateDatabase()
