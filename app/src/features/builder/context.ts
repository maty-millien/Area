import type { ListName } from "@shared/graph"
import { createContext, useContext } from "react"

import type { Catalog } from "@/src/features/builder/catalog"
import type { Issue } from "@/src/features/builder/errors"
import type { Draft } from "@/src/features/builder/graph"
import type { Focusable } from "@/src/features/builder/listbox-model"
import type { BuilderText } from "@/src/features/builder/text"

export const focusKeys = {
  name: "name",
  type: (nodeId: string) => `type:${nodeId}`,
  field: (nodeId: string, field: string) => `field:${nodeId}:${field}`,
  move: (nodeId: string, offset: -1 | 1) => `move:${nodeId}:${offset}`,
  remove: (nodeId: string) => `remove:${nodeId}`,
  add: (list: ListName) => `add:${list}`,
  addCondition: "condition:add",
  removeCondition: "condition:remove",
  template: (id: string) => `template:${id}`,
  save: "save",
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

type BuilderState = {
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
