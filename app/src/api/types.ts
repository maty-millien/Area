import type { Api } from "./client"

type Data<T extends (...args: never[]) => Promise<{ data: unknown }>> =
  NonNullable<Awaited<ReturnType<T>>["data"]>

export type Workflow = Data<Api["api"]["workflows"]["get"]>[number]

export type Run = Data<ReturnType<Api["api"]["runs"]>["get"]>

export type RunStatus = Run["status"]

export type RunStep = Run["steps"][number]
