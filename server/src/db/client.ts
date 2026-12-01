import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import { runs, workflows } from "./schema"

export const db = drizzle({
  connection: {
    url: process.env.DATABASE_URL ?? "postgres://area:area@localhost:5432/area",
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
