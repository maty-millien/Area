import { Elysia, t } from "elysia"
import { ErrorBody } from "../errors"
import { demoWorkflow } from "./fixtures"
import { Workflow, WorkflowInput } from "./schemas"

const params = t.Object({ id: t.String() })
const notFound = { message: "Workflow not found" }
const detail = { tags: ["Workflows"] }

export const workflows = new Elysia({ prefix: "/workflows" })
  .get("", () => [demoWorkflow], {
    response: t.Array(Workflow),
    detail: { ...detail, summary: "List workflows" },
  })
  .post(
    "",
    ({ body, status }) => {
      const now = new Date().toISOString()
      return status(201, {
        ...body,
        id: "wf_2",
        enabled: false,
        createdAt: now,
        updatedAt: now,
      })
    },
    {
      body: WorkflowInput,
      response: { 201: Workflow },
      detail: { ...detail, summary: "Create a workflow, disabled" },
    },
  )
  .get(
    "/:id",
    ({ params, status }) =>
      params.id === demoWorkflow.id ? demoWorkflow : status(404, notFound),
    {
      params,
      response: { 200: Workflow, 404: ErrorBody },
      detail: { ...detail, summary: "Get a workflow" },
    },
  )
  .put(
    "/:id",
    ({ params, body, status }) =>
      params.id === demoWorkflow.id
        ? { ...demoWorkflow, ...body, updatedAt: new Date().toISOString() }
        : status(404, notFound),
    {
      params,
      body: WorkflowInput,
      response: { 200: Workflow, 404: ErrorBody },
      detail: { ...detail, summary: "Replace a workflow's name and graph" },
    },
  )
  .patch(
    "/:id",
    ({ params, body, status }) =>
      params.id === demoWorkflow.id
        ? {
            ...demoWorkflow,
            enabled: body.enabled,
            updatedAt: new Date().toISOString(),
          }
        : status(404, notFound),
    {
      params,
      body: t.Object({ enabled: t.Boolean() }),
      response: { 200: Workflow, 404: ErrorBody },
      detail: { ...detail, summary: "Enable or disable a workflow" },
    },
  )
  .delete(
    "/:id",
    ({ params, status }) =>
      params.id === demoWorkflow.id
        ? status(204, undefined)
        : status(404, notFound),
    {
      params,
      response: { 204: t.Void(), 404: ErrorBody },
      detail: { ...detail, summary: "Delete a workflow" },
    },
  )
