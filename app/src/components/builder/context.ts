import { createContext, useContext } from "react"

import type { Catalog } from "../../builder/catalog"
import type { Issue } from "../../builder/errors"
import type { Draft, ListName } from "../../builder/graph"
import type { Focusable } from "../../lib/listbox"
import type { BuilderText } from "./text"

// Every control that focus may need to reach after an edit registers under a
// key, so the builder can put focus back on something meaningful when the
// element that had it moves or disappears.
export const focusKeys = {
  name: "name",
  type: (nodeId: string) => `type:${nodeId}`,
  field: (nodeId: string, field: string) => `field:${nodeId}:${field}`,
  move: (nodeId: string, offset: -1 | 1) => `move:${nodeId}:${offset}`,
  remove: (nodeId: string) => `remove:${nodeId}`,
  add: (list: ListName) => `add:${list}`,
  addCondition: "condition:add",
  removeCondition: "condition:remove",
  summary: "summary"
}

const nodeKeys = new Set(["type", "field", "move", "remove"])

export const nodeOfKey = (key: string) => {
  const [kind, nodeId] = key.split(":")
  return kind && nodeId && nodeKeys.has(kind) && nodeId !== "condition"
    ? nodeId
    : null
}

export type BuilderActions = {
  setDraft: (draft: Draft, focus?: string, announcement?: string) => void
  add: (list: ListName, index?: number) => void
  remove: (nodeId: string) => void
  move: (nodeId: string, offset: -1 | 1) => void
  addCondition: () => void
  removeCondition: () => void
}

export type BuilderState = {
  draft: Draft
  catalog: Catalog
  text: BuilderText
  issues: readonly Issue[]
  register: (key: string) => (element: Focusable | null) => void
  focus: (key: string, reveal?: boolean) => void
  open: string | null
  toggle: (nodeId: string) => void
  actions: BuilderActions
}

export const Builder = createContext<BuilderState | null>(null)

export const useBuilder = () => {
  const state = useContext(Builder)
  if (!state) throw new Error("useBuilder needs a builder around it")
  return state
}
