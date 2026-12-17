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

export class MissingKey extends Error {
  constructor(readonly key: string) {
    super(`Missing {{ ${key} }}`)
  }
}

export const substitute = (
  text: string,
  scope: ReadonlyMap<string, Readonly<Record<string, string>>>
) =>
  text.replace(referencePattern, raw => {
    const [reference] = findReferences(raw)
    if (!reference?.node) throw new Error(`${raw} is not a valid reference`)
    const outputs = scope.get(reference.node)
    const value =
      outputs && Object.hasOwn(outputs, reference.key)
        ? outputs[reference.key]
        : undefined
    if (value === undefined)
      throw new MissingKey(`${reference.node}.${reference.key}`)
    return value
  })
