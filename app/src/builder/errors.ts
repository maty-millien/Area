import type { ServerIssue } from "../api/types"
import type { FieldProblem } from "./schema-form"

// One shape for every problem shown in the builder, whether the client found
// it before saving or the server refused the save with a 422. It is placed
// like the server's errors: a node id ("trigger", "condition" or a reaction),
// or null for the workflow itself, and a field, or null for the whole node.
// The code picks the translated message, builder.issues.<code>, and values
// fill its placeholders.

export type IssueCode =
  | FieldProblem["code"]
  | "chooseType"
  | "unknownType"
  | "malformedReference"
  | "unknownNode"
  | "notBefore"
  | "unknownKey"
  | "noKeys"
  | "leftNeedsReference"
  | "rightHasReference"
  | "server"

export type Issue = {
  nodeId: string | null
  field: string | null
  code: IssueCode
  values: Record<string, string | number>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

const isServerIssue = (value: unknown): value is ServerIssue =>
  isRecord(value) &&
  typeof value.nodeId === "string" &&
  (value.field === null || typeof value.field === "string") &&
  typeof value.message === "string"

// The server answers 422 with { message, errors } when the graph breaks a
// rule. Elysia's own body validation also answers 422, with another shape,
// so the body is checked instead of trusted.
export const fromServer = (body: unknown): Issue[] | null => {
  if (!isRecord(body) || !Array.isArray(body.errors)) return null
  const errors: unknown[] = body.errors
  return errors.filter(isServerIssue).map(({ nodeId, field, message }) => ({
    nodeId,
    field,
    code: "server",
    values: { message }
  }))
}

export const issuesAt = (
  issues: readonly Issue[],
  nodeId: string | null,
  field: string | null
) => issues.filter(issue => issue.nodeId === nodeId && issue.field === field)

export const issuesOfNode = (issues: readonly Issue[], nodeId: string) =>
  issues.filter(issue => issue.nodeId === nodeId)
