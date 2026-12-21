import { ErrorBody, signedIn } from "@server/src/auth"
import { db, isUuid } from "@server/src/db/client"
import { runs as table, workflows } from "@server/src/db/schema"
import { Run } from "@server/src/runs/schemas"
import { ownedWorkflow } from "@server/src/workflows/routes"
import { and, desc, eq } from "drizzle-orm"
import { Elysia, t } from "elysia"

const toRun = ({
  startedAt,
  finishedAt,
  ...run
}: typeof table.$inferSelect) => ({
  ...run,
  startedAt: startedAt.toISOString(),
  finishedAt: finishedAt?.toISOString() ?? null
})

const idParams = t.Object({ id: t.String() })
const detail = { tags: ["Runs"] }

export const runs = new Elysia()
  .use(signedIn)
  .get(
    "/workflows/:id/runs",
    async ({ params, status, user }) => {
      const where = ownedWorkflow(params.id, user.id)
      const [workflow] = where
        ? await db.select({ id: workflows.id }).from(workflows).where(where)
        : []
      if (!workflow) return status(404, { message: "Workflow not found" })
      const rows = await db
        .select()
        .from(table)
        .where(eq(table.workflowId, workflow.id))
        .orderBy(desc(table.startedAt))
        .limit(100)
      return rows.map(toRun)
    },
    {
      params: idParams,
      signedIn: true,
      response: { 200: t.Array(Run), 404: ErrorBody, 401: ErrorBody },
      detail: {
        ...detail,
        summary: "Last 100 runs of a workflow, newest first"
      }
    }
  )
  .get(
    "/runs/:id",
    async ({ params, status, user }) => {
      const [row] = isUuid(params.id)
        ? await db
            .select({ run: table })
            .from(table)
            .innerJoin(workflows, eq(workflows.id, table.workflowId))
            .where(and(eq(table.id, params.id), eq(workflows.userId, user.id)))
        : []
      return row ? toRun(row.run) : status(404, { message: "Run not found" })
    },
    {
      params: idParams,
      signedIn: true,
      response: { 200: Run, 404: ErrorBody, 401: ErrorBody },
      detail: { ...detail, summary: "Get a run" }
    }
  )
