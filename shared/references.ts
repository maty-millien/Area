export const referencePattern = /\{\{([^{}]*)\}\}/g
const partsPattern = /^\s*([a-z][a-z0-9_]*)\.([a-z][a-z0-9_]*)\s*$/

export type Reference =
  | { raw: string; node: string; key: string }
  | { raw: string; node: null; key: null }

export const findReferences = (text: string): Reference[] =>
  [...text.matchAll(referencePattern)].map(([raw, inside = ""]) => {
    const parts = inside.match(partsPattern)
    return parts?.[1] && parts[2]
      ? { raw, node: parts[1], key: parts[2] }
      : { raw, node: null, key: null }
  })

export const hasReference = (value: unknown) =>
  typeof value === "string" && findReferences(value).length > 0
