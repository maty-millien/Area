import { findReferences, referencePattern } from "@shared/references"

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
