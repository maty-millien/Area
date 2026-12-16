import { and, eq, sql } from "drizzle-orm"
import { Elysia, t } from "elysia"

import { db, isUuid } from "../db/client"
import { workflows as table } from "../db/schema"
import { ErrorBody } from "../errors"
import { registry } from "../services/registry"
import { signedIn } from "../session"
import { InvalidWorkflow, Workflow, WorkflowInput } from "./schemas"
import { validateGraph } from "./validate"

export const ownedWorkflow = (id: string, userId: string) =>
  isUuid(id) ? and(eq(table.id, id), eq(table.userId, userId)) : undefined

const findWorkflow = async (id: string, userId: string) => {
  const where = ownedWorkflow(id, userId)
  const [row] = where ? await db.select().from(table).where(where) : []
  return row
}

const toWorkflow = ({
  id,
  name,
  enabled,
  graph,
  createdAt,
  updatedAt
}: typeof table.$inferSelect) => ({
  id,
  name,
  enabled,
  graph,
  createdAt: createdAt.toISOString(),
  updatedAt: updatedAt.toISOString()
})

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
  .get(
    "",
    async ({ user }) =>
      (
        await db
          .select()
          .from(table)
          .where(eq(table.userId, user.id))
          .orderBy(table.createdAt)
      ).map(toWorkflow),
    {
      signedIn: true,
      response: { 200: t.Array(Workflow), 401: ErrorBody },
      detail: { ...detail, summary: "List workflows" }
    }
  )
  .post(
    "",
    async ({ body, status, user }) => {
      const error = invalid(body)
      if (error) return status(422, error)
      const [row] = await db
        .insert(table)
        .values({ ...body, userId: user.id })
        .returning()
      if (!row) throw new Error("The workflow was not saved")
      return status(201, toWorkflow(row))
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
      const row = await findWorkflow(params.id, user.id)
      return row ? toWorkflow(row) : status(404, notFound)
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
        .returning()
      return row ? toWorkflow(row) : status(404, notFound)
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
            .returning()
        : []
      return row ? toWorkflow(row) : status(404, notFound)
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
