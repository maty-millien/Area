import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core"

import type { Failure, RunStatus, Step } from "../runs/schemas"
import type { Graph } from "../workflows/schemas"
import { user } from "./auth-schema"

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

export const workflows = pgTable(
  "workflows",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    enabled: boolean().notNull().default(false),
    graph: jsonb().$type<Graph>().notNull(),
    baselinePending: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: createdAt()
  },
  table => [
    index().on(table.userId),
    check(
      "workflows_graph_object",
      sql`jsonb_typeof(${table.graph}) = 'object'`
    )
  ]
)

export const runs = pgTable(
  "runs",
  {
    id: uuid().primaryKey().defaultRandom(),
    workflowId: uuid()
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" }),
    status: text().$type<RunStatus>().notNull().default("running"),
    startedAt: createdAt(),
    finishedAt: timestamp({ withTimezone: true }),
    failure: jsonb().$type<Failure>(),
    steps: jsonb().$type<Step[]>().notNull().default([])
  },
  table => [index().on(table.workflowId, table.startedAt.desc())]
)

export * from "./auth-schema"
