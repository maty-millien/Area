import { hasReference } from "./references"

// Turns a node type's parameters, a JSON Schema object from about.json, into
// the fields of its form, and the text typed in a field into the value the
// schema expects. Only the keywords the catalog uses are read: type,
// required, minimum, maximum, maxLength, pattern and format. Anything else is
// left to the server, which validates the whole workflow on save.

export type FieldKind = "text" | "integer" | "number" | "boolean"

export type FieldSpec = {
  name: string
  kind: FieldKind
  required: boolean
  // Only text fields can hold {{ node.key }}, as the server requires.
  acceptsReferences: boolean
  format: string | null
  pattern: string | null
  minimum: number | null
  maximum: number | null
  maxLength: number | null
}

export type FieldProblem =
  | { code: "required" }
  | { code: "integer" }
  | { code: "number" }
  | { code: "boolean" }
  | { code: "minimum"; limit: number }
  | { code: "maximum"; limit: number }
  | { code: "pattern" }
  | { code: "format"; format: string }
  | { code: "referenceNotText" }

export type Parsed =
  | { ok: true; value: unknown }
  | { ok: false; value: string; problem: FieldProblem }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const numberOr = (value: unknown) => (typeof value === "number" ? value : null)

const stringOr = (value: unknown) => (typeof value === "string" ? value : null)

const kindOf = (type: unknown): FieldKind =>
  type === "integer" || type === "number" || type === "boolean" ? type : "text"

export const fieldsOf = (schema: unknown): FieldSpec[] => {
  if (!isRecord(schema) || !isRecord(schema.properties)) return []
  const required = new Set(
    Array.isArray(schema.required) ? schema.required : []
  )
  return Object.entries(schema.properties).map(([name, property]) => {
    const spec = isRecord(property) ? property : {}
    const kind = kindOf(spec.type)
    return {
      name,
      kind,
      required: required.has(name),
      acceptsReferences: kind === "text" && spec.type === "string",
      format: stringOr(spec.format),
      pattern: stringOr(spec.pattern),
      minimum: numberOr(spec.minimum),
      maximum: numberOr(spec.maximum),
      maxLength: numberOr(spec.maxLength)
    }
  })
}

const integerPattern = /^[+-]?\d+$/
const dateTimePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

const matchesFormat = (format: string, text: string) => {
  if (format === "uri") return URL.canParse(text)
  if (format === "date-time")
    return dateTimePattern.test(text) && !Number.isNaN(Date.parse(text))
  return true
}

const matchesPattern = (pattern: string, text: string) => {
  try {
    return new RegExp(pattern, "u").test(text)
  } catch {
    return true
  }
}

const fail = (value: string, problem: FieldProblem): Parsed => ({
  ok: false,
  value,
  problem
})

const parseText = (spec: FieldSpec, text: string): Parsed => {
  // A reference is replaced when the workflow runs, so its format can only
  // be checked then. The server skips the same checks.
  if (hasReference(text)) return { ok: true, value: text }
  if (spec.pattern !== null && !matchesPattern(spec.pattern, text))
    return fail(text, { code: "pattern" })
  if (spec.format !== null && !matchesFormat(spec.format, text))
    return fail(text, { code: "format", format: spec.format })
  return { ok: true, value: text }
}

const parseNumber = (spec: FieldSpec, text: string): Parsed => {
  const trimmed = text.trim()
  if (spec.kind === "integer" && !integerPattern.test(trimmed))
    return fail(text, { code: "integer" })
  const value = Number(trimmed)
  if (trimmed === "" || !Number.isFinite(value))
    return fail(text, { code: "number" })
  if (spec.minimum !== null && value < spec.minimum)
    return fail(text, { code: "minimum", limit: spec.minimum })
  if (spec.maximum !== null && value > spec.maximum)
    return fail(text, { code: "maximum", limit: spec.maximum })
  return { ok: true, value }
}

// undefined means "leave the parameter out", for an empty optional field.
export const parseField = (spec: FieldSpec, text: string): Parsed => {
  if (text.trim() === "")
    return spec.required
      ? fail(text, { code: "required" })
      : { ok: true, value: undefined }
  if (spec.kind !== "text" && hasReference(text))
    return fail(text, { code: "referenceNotText" })
  if (spec.kind === "text") return parseText(spec, text)
  if (spec.kind === "boolean")
    return text === "true" || text === "false"
      ? { ok: true, value: text === "true" }
      : fail(text, { code: "boolean" })
  return parseNumber(spec, text)
}
