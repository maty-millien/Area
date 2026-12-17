import type { ServerIssue } from "@/src/api/types"
import type { FieldProblem } from "@/src/features/builder/schema-form"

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
