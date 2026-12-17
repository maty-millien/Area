import type { Graph, Operator, Reaction } from "@/src/api/types"

const generated = /^node_(\d+)$/

const nodeId = (number: number) => `node_${number}`

export const nextNumberAfter = (ids: Iterable<string>) => {
  let highest = 0
  for (const id of ids) {
    const digits = generated.exec(id)?.[1]
    if (digits) highest = Math.max(highest, Number(digits))
  }
  return highest + 1
}

export type Params = Record<string, string>

export type DraftNode = { id: string; type: string; params: Params }

type DraftCondition = {
  left: string
  operator: Operator
  right: string
  ifTrue: DraftNode[]
  ifFalse: DraftNode[]
}

export type Draft = {
  name: string
  trigger: { type: string; params: Params }
  steps: DraftNode[]
  condition: DraftCondition | null
  nextNumber: number
}

export type ListName = "steps" | "ifTrue" | "ifFalse"

type Place = { list: ListName; index: number }

export const listNames: readonly ListName[] = ["steps", "ifTrue", "ifFalse"]

export const emptyDraft = (): Draft => ({
  name: "",
  trigger: { type: "", params: {} },
  steps: [],
  condition: null,
  nextNumber: 1
})

const toText = (value: unknown) => {
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean")
    return String(value)
  return value === undefined || value === null ? "" : JSON.stringify(value)
}

const toParams = (params: Record<string, unknown>): Params =>
  Object.fromEntries(
    Object.entries(params).map(([field, value]) => [field, toText(value)])
  )

const toNode = ({ id, type, params }: Reaction): DraftNode => ({
  id,
  type,
  params: toParams(params)
})

export const fromWorkflow = ({
  name,
  graph
}: {
  name: string
  graph: Graph
}): Draft => {
  const { trigger, steps, condition } = graph
  const reactions = [
    ...steps,
    ...(condition?.ifTrue ?? []),
    ...(condition?.ifFalse ?? [])
  ]
  return {
    name,
    trigger: { type: trigger.type, params: toParams(trigger.params) },
    steps: steps.map(toNode),
    condition: condition
      ? {
          left: condition.left,
          operator: condition.operator,
          right: condition.right,
          ifTrue: condition.ifTrue.map(toNode),
          ifFalse: condition.ifFalse.map(toNode)
        }
      : null,
    nextNumber: nextNumberAfter(reactions.map(node => node.id))
  }
}

export const listOf = (draft: Draft, list: ListName): DraftNode[] | null =>
  list === "steps" ? draft.steps : (draft.condition?.[list] ?? null)

export const allNodes = (draft: Draft) =>
  listNames.flatMap(list => listOf(draft, list) ?? [])

export const locate = (draft: Draft, id: string): Place | null => {
  for (const list of listNames) {
    const index = listOf(draft, list)?.findIndex(node => node.id === id) ?? -1
    if (index >= 0) return { list, index }
  }
  return null
}

const updateList = (
  draft: Draft,
  list: ListName,
  update: (nodes: DraftNode[]) => DraftNode[]
): Draft => {
  if (list === "steps") return { ...draft, steps: update(draft.steps) }
  const { condition } = draft
  if (!condition) return draft
  return list === "ifTrue"
    ? {
        ...draft,
        condition: { ...condition, ifTrue: update(condition.ifTrue) }
      }
    : {
        ...draft,
        condition: { ...condition, ifFalse: update(condition.ifFalse) }
      }
}

const updateNode = (
  draft: Draft,
  id: string,
  update: (node: DraftNode) => DraftNode
): Draft => {
  const place = locate(draft, id)
  return place
    ? updateList(draft, place.list, nodes =>
        nodes.map(node => (node.id === id ? update(node) : node))
      )
    : draft
}

export const setName = (draft: Draft, name: string): Draft => ({
  ...draft,
  name
})

export const setTrigger = (draft: Draft, type: string): Draft =>
  type === draft.trigger.type
    ? draft
    : { ...draft, trigger: { type, params: {} } }

export const setTriggerParam = (
  draft: Draft,
  field: string,
  value: string
): Draft => ({
  ...draft,
  trigger: {
    ...draft.trigger,
    params: { ...draft.trigger.params, [field]: value }
  }
})

export const addReaction = (
  draft: Draft,
  place: Place,
  type: string
): { draft: Draft; id: string } | null => {
  const nodes = listOf(draft, place.list)
  if (!nodes) return null
  const index = Math.min(Math.max(place.index, 0), nodes.length)
  const id = nodeId(draft.nextNumber)
  const node: DraftNode = { id, type, params: {} }
  return {
    id,
    draft: {
      ...updateList(draft, place.list, list => list.toSpliced(index, 0, node)),
      nextNumber: draft.nextNumber + 1
    }
  }
}

export const removeReaction = (draft: Draft, id: string): Draft => {
  const place = locate(draft, id)
  return place
    ? updateList(draft, place.list, nodes =>
        nodes.filter(node => node.id !== id)
      )
    : draft
}

export const moveReaction = (
  draft: Draft,
  id: string,
  offset: -1 | 1
): Draft => {
  const place = locate(draft, id)
  const nodes = place ? listOf(draft, place.list) : null
  if (!place || !nodes) return draft
  const target = place.index + offset
  const node = nodes[place.index]
  if (!node || target < 0 || target >= nodes.length) return draft
  return updateList(draft, place.list, list =>
    list.toSpliced(place.index, 1).toSpliced(target, 0, node)
  )
}

export const canMove = (draft: Draft, id: string, offset: -1 | 1) =>
  moveReaction(draft, id, offset) !== draft

export const setReactionType = (
  draft: Draft,
  id: string,
  type: string
): Draft =>
  updateNode(draft, id, node =>
    node.type === type ? node : { ...node, type, params: {} }
  )

export const setReactionParam = (
  draft: Draft,
  id: string,
  field: string,
  value: string
): Draft =>
  updateNode(draft, id, node => ({
    ...node,
    params: { ...node.params, [field]: value }
  }))

export const addCondition = (draft: Draft): Draft =>
  draft.condition
    ? draft
    : {
        ...draft,
        condition: {
          left: "",
          operator: "equals",
          right: "",
          ifTrue: [],
          ifFalse: []
        }
      }

export const removeCondition = (draft: Draft): Draft => ({
  ...draft,
  condition: null
})

export const setCondition = (
  draft: Draft,
  change: Partial<Pick<DraftCondition, "left" | "operator" | "right">>
): Draft =>
  draft.condition
    ? { ...draft, condition: { ...draft.condition, ...change } }
    : draft
