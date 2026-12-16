// The same grammar as the server's server/src/workflows/references.ts. The
// server package only exports its app, so the client keeps its own copy, and
// tests/builder/references.test.ts runs both on the same inputs to keep them
// equal.
const referencePattern = /\{\{([^{}]*)\}\}/g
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

export const replaceReferences = (
  text: string,
  replace: (reference: Reference) => string
) =>
  text.replaceAll(referencePattern, raw => {
    const [reference] = findReferences(raw)
    return reference ? replace(reference) : raw
  })

export const hasReference = (text: string) => findReferences(text).length > 0

export const formatReference = (node: string, key: string) =>
  `{{ ${node}.${key} }}`

export type Selection = { start: number; end: number }

// Puts the reference in place of the selection, or at the cursor, and gives
// the cursor position right after it, so typing can go on.
export const insertReference = (
  text: string,
  selection: Selection,
  reference: string
) => {
  const clamp = (position: number) =>
    Math.min(Math.max(position, 0), text.length)
  const start = clamp(Math.min(selection.start, selection.end))
  const end = clamp(Math.max(selection.start, selection.end))
  return {
    text: text.slice(0, start) + reference + text.slice(end),
    cursor: start + reference.length
  }
}

export const referencesNode = (text: string, node: string) =>
  findReferences(text).some(reference => reference.node === node)
