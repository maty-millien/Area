export type RequestError =
  | { kind: "unreachable" }
  | { kind: "status"; status: number }

export type EdenError = { status: unknown; value: unknown }

export const toRequestError = (error: EdenError): RequestError =>
  error.value instanceof Error || typeof error.status !== "number"
    ? { kind: "unreachable" }
    : { kind: "status", status: error.status }
