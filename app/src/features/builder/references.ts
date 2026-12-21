import {
  findReferences,
  type Reference,
  referencePattern
} from "@shared/references"

export const replaceReferences = (
  text: string,
  replace: (reference: Reference) => string
) =>
  text.replaceAll(referencePattern, raw => {
    const [reference] = findReferences(raw)
    return reference ? replace(reference) : raw
  })

export const formatReference = (node: string, key: string) =>
  `{{ ${node}.${key} }}`

export type Selection = { start: number; end: number }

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
