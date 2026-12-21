import { findReferences } from "@shared/references"

import type { Params } from "@/src/features/builder/graph"
import { replaceReferences } from "@/src/features/builder/references"
import type { FieldSpec } from "@/src/features/builder/schema-form"

type Describe = (node: string, key: string) => string

type SummaryItem = { field: string; value: string }

export const readableText = (text: string, describe: Describe) =>
  replaceReferences(text, reference =>
    reference.node ? describe(reference.node, reference.key) : reference.raw
  )
    .replaceAll(/\s+/g, " ")
    .trim()

export const summaryItems = (
  fields: readonly FieldSpec[],
  params: Params,
  describe: Describe,
  limit = 3
): SummaryItem[] =>
  fields
    .flatMap(spec => {
      const value = readableText(params[spec.name] ?? "", describe)
      return value === "" ? [] : [{ field: spec.name, value }]
    })
    .slice(0, limit)

export const usedValues = (text: string) => {
  const seen = new Set<string>()
  return findReferences(text).flatMap(reference => {
    if (!reference.node) return []
    const id = `${reference.node}.${reference.key}`
    if (seen.has(id)) return []
    seen.add(id)
    return [{ node: reference.node, key: reference.key }]
  })
}

export const singleReference = (text: string) => {
  const [reference, ...rest] = findReferences(text)
  if (!reference?.node || rest.length > 0) return null
  return text.trim() === reference.raw ? reference : null
}
