import { createContext, useContext } from "react"

import type { Catalog } from "../../builder/catalog"
import type { Issue } from "../../builder/errors"
import type { Draft, ListName } from "../../builder/graph"
import type { Focusable } from "../select"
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

export type BuilderActions = {
  setDraft: (draft: Draft, focus?: string, announcement?: string) => void
  add: (list: ListName) => void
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
  focus: (key: string) => void
  actions: BuilderActions
}

export const Builder = createContext<BuilderState | null>(null)

export const useBuilder = () => {
  const state = useContext(Builder)
  if (!state) throw new Error("useBuilder needs a builder around it")
  return state
}
