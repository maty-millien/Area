import { ErrorBody, signedIn } from "@server/src/auth"
import { db, isUuid } from "@server/src/db/client"
import { runs, workflows as table } from "@server/src/db/schema"
import { registry } from "@server/src/services/registry"
import {
  InvalidWorkflow,
  Workflow,
  WorkflowInput
} from "@server/src/workflows/schemas"
import { validateGraph } from "@server/src/workflows/validate"
import { and, desc, eq, type SQL, sql } from "drizzle-orm"
import { Elysia, t } from "elysia"

export const ownedWorkflow = (id: string, userId: string) =>
  isUuid(id) ? and(eq(table.id, id), eq(table.userId, userId)) : undefined

const lastRun = db
  .select({
    status: runs.status,
    startedAt: runs.startedAt,
    finishedAt: runs.finishedAt
  })
  .from(runs)
  .where(eq(runs.workflowId, table.id))
  .orderBy(desc(runs.startedAt))
  .limit(1)
  .as("last_run")

const selectWorkflows = async (where: SQL) =>
  (
    await db
      .select({
        workflow: table,
        status: lastRun.status,
        startedAt: lastRun.startedAt,
        finishedAt: lastRun.finishedAt
      })
      .from(table)
      .leftJoinLateral(lastRun, sql`true`)
      .where(where)
      .orderBy(table.createdAt)
  ).map(({ workflow, status, startedAt, finishedAt }) => ({
    id: workflow.id,
    name: workflow.name,
    enabled: workflow.enabled,
    graph: workflow.graph,
    createdAt: workflow.createdAt.toISOString(),
    updatedAt: workflow.updatedAt.toISOString(),
    lastRun:
      status && startedAt
        ? {
            status,
            startedAt: startedAt.toISOString(),
            finishedAt: finishedAt?.toISOString() ?? null
          }
        : null
  }))

const findWorkflow = async (id: string, userId: string) => {
  const where = ownedWorkflow(id, userId)
  const [workflow] = where ? await selectWorkflows(where) : []
  return workflow
}

const invalid = (body: typeof WorkflowInput.static) => {
  const errors = validateGraph(body.graph, registry)
  return errors.length > 0 ? { message: "Invalid workflow", errors } : null
}

const idParams = t.Object({ id: t.String() })
const notFound = { message: "Workflow not found" }
const detail = { tags: ["Workflows"] }

export const workflows = new Elysia({ prefix: "/workflows" })
  .use(signedIn)
  .onError(({ code, error, status }) => {
    if (code === "VALIDATION" && error.type === "body")
      return status(422, {
        message: "Invalid workflow",
        errors: [
          {
            nodeId: "workflow",
            field: null,
            message: "Invalid workflow format"
          }
        ]
      })
  })
  .get("", async ({ user }) => selectWorkflows(eq(table.userId, user.id)), {
    signedIn: true,
    response: { 200: t.Array(Workflow), 401: ErrorBody },
    detail: { ...detail, summary: "List workflows" }
  })
  .post(
    "",
    async ({ body, status, user }) => {
      const error = invalid(body)
      if (error) return status(422, error)
      const [row] = await db
        .insert(table)
        .values({ ...body, userId: user.id })
        .returning({ id: table.id })
      const workflow = row && (await findWorkflow(row.id, user.id))
      if (!workflow) throw new Error("The workflow was not saved")
      return status(201, workflow)
    },
    {
      body: WorkflowInput,
      signedIn: true,
      response: { 201: Workflow, 422: InvalidWorkflow, 401: ErrorBody },
      detail: { ...detail, summary: "Create a workflow, disabled" }
    }
  )
  .get(
    "/:id",
    async ({ params, status, user }) => {
      const workflow = await findWorkflow(params.id, user.id)
      return workflow ?? status(404, notFound)
    },
    {
      params: idParams,
      signedIn: true,
      response: { 200: Workflow, 404: ErrorBody, 401: ErrorBody },
      detail: { ...detail, summary: "Get a workflow" }
    }
  )
  .put(
    "/:id",
    async ({ params, body, status, user }) => {
      const current = await findWorkflow(params.id, user.id)
      if (!current) return status(404, notFound)
      const error = invalid(body)
      if (error) return status(422, error)
      const [row] = await db
        .update(table)
        .set({
          ...body,
          baselinePending: sql`${table.baselinePending} OR ${table.graph} -> 'trigger' IS DISTINCT FROM ${JSON.stringify(body.graph.trigger)}::jsonb`,
          updatedAt: new Date()
        })
        .where(eq(table.id, current.id))
        .returning({ id: table.id })
      const workflow = row && (await findWorkflow(row.id, user.id))
      return workflow ?? status(404, notFound)
    },
    {
      params: idParams,
      body: WorkflowInput,
      signedIn: true,
      response: {
        200: Workflow,
        404: ErrorBody,
        422: InvalidWorkflow,
        401: ErrorBody
      },
      detail: { ...detail, summary: "Replace a workflow's name and graph" }
    }
  )
  .patch(
    "/:id",
    async ({ params, body, status, user }) => {
      const where = ownedWorkflow(params.id, user.id)
      const [row] = where
        ? await db
            .update(table)
            .set({
              enabled: body.enabled,
              baselinePending: sql`${table.baselinePending} OR (${body.enabled} AND NOT ${table.enabled})`,
              updatedAt: new Date()
            })
            .where(where)
            .returning({ id: table.id })
        : []
      const workflow = row && (await findWorkflow(row.id, user.id))
      return workflow ?? status(404, notFound)
    },
    {
      params: idParams,
      body: t.Object({ enabled: t.Boolean() }),
      signedIn: true,
      response: {
        200: Workflow,
        404: ErrorBody,
        401: ErrorBody,
        422: InvalidWorkflow
      },
      detail: { ...detail, summary: "Enable or disable a workflow" }
    }
  )
  .delete(
    "/:id",
    async ({ params, status, user }) => {
      const where = ownedWorkflow(params.id, user.id)
      const [row] = where
        ? await db.delete(table).where(where).returning({ id: table.id })
        : []
      return row ? status(204, undefined) : status(404, notFound)
    },
    {
      params: idParams,
      signedIn: true,
      response: { 204: t.Void(), 404: ErrorBody, 401: ErrorBody },
      detail: { ...detail, summary: "Delete a workflow" }
    }
  )
