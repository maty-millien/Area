import { Elysia, type Static, t } from "elysia"
import { ErrorBody } from "../errors"
import { demoWorkflow } from "../workflows/fixtures"

const Run = t.Object({
  id: t.String(),
  workflowId: t.String(),
  status: t.Union([
    t.Literal("running"),
    t.Literal("succeeded"),
    t.Literal("failed"),
  ]),
  startedAt: t.String({ format: "date-time" }),
  finishedAt: t.Nullable(t.String({ format: "date-time" })),
  failure: t.Nullable(
    t.Object({
      nodeId: t.String(),
      missingKey: t.Nullable(
        t.String({ description: "Referenced key absent at runtime" }),
      ),
      message: t.String(),
    }),
  ),
})

const fixtures: Static<typeof Run>[] = [
  {
    id: "run_2",
    workflowId: demoWorkflow.id,
    status: "failed",
    startedAt: "2026-11-30T10:00:00.000Z",
    finishedAt: "2026-11-30T10:00:02.000Z",
    failure: {
      nodeId: "issue",
      missingKey: "run_url",
      message: "Missing {{ trigger.run_url }}",
    },
  },
  {
    id: "run_1",
    workflowId: demoWorkflow.id,
    status: "succeeded",
    startedAt: "2026-11-30T09:30:00.000Z",
    finishedAt: "2026-11-30T09:30:03.000Z",
    failure: null,
  },
]

const params = t.Object({ id: t.String() })
const detail = { tags: ["Runs"] }

export const runs = new Elysia()
  .get(
    "/workflows/:id/runs",
    ({ params, status }) =>
      params.id === demoWorkflow.id
        ? fixtures
        : status(404, { message: "Workflow not found" }),
    {
      params,
      response: { 200: t.Array(Run), 404: ErrorBody },
      detail: { ...detail, summary: "Runs of a workflow, newest first" },
    },
  )
  .get(
    "/runs/:id",
    ({ params, status }) =>
      fixtures.find(run => run.id === params.id) ??
      status(404, { message: "Run not found" }),
    {
      params,
      response: { 200: Run, 404: ErrorBody },
      detail: { ...detail, summary: "Get a run" },
    },
  )
