import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import { runs, workflows } from "./schema"

const url = process.env.DATABASE_URL
if (!url) throw new Error("Set DATABASE_URL to the PostgreSQL database to use")

export const db = drizzle({
  connection: {
    url,
    onnotice: () => {},
  },
  schema: { workflows, runs },
  casing: "snake_case",
})

export const migrateDatabase = () =>
  migrate(db, { migrationsFolder: `${import.meta.dir}/../../drizzle` })

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isUuid = (id: string) => uuidPattern.test(id)
