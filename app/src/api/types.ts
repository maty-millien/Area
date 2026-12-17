import type { Api } from "@/src/api/client"

type Data<T extends (...args: never[]) => Promise<{ data: unknown }>> =
  NonNullable<Awaited<ReturnType<T>>["data"]>

export type Workflow = Data<Api["api"]["workflows"]["get"]>[number]

export type Run = Data<ReturnType<Api["api"]["runs"]>["get"]>

export type RunStatus = Run["status"]

export type RunStep = Run["steps"][number]

export type Graph = Workflow["graph"]

export type Reaction = Graph["steps"][number]

export type Operator = NonNullable<Graph["condition"]>["operator"]

export type About = Data<Api["about.json"]["get"]>

export type Service = About["server"]["services"][number]

export type NodeType = Service["actions"][number]

type SaveError = NonNullable<
  Awaited<ReturnType<Api["api"]["workflows"]["post"]>>["error"]
>

export type ServerIssue = Extract<
  SaveError,
  { status: 422 }
>["value"]["errors"][number]

export type RequestError =
  | { kind: "unreachable" }
  | { kind: "status"; status: number }

export type EdenError = { status: unknown; value: unknown }

export const toRequestError = (error: EdenError): RequestError =>
  error.value instanceof Error || typeof error.status !== "number"
    ? { kind: "unreachable" }
    : { kind: "status", status: error.status }
