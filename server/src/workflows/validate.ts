import type { Registry } from "@server/src/services/registry"
import type { Graph, ValidationError } from "@server/src/workflows/schemas"
import {
  checkCondition,
  checkReferences,
  type GraphProblem,
  type ListName,
  nodeIdsOf,
  nodesIn,
  type Publishes,
  reactionsOf,
  scopeAt,
  type ScopeEntry
} from "@shared/graph"
import { hasReference } from "@shared/references"
import type { TObject } from "@sinclair/typebox"
import { Value, ValueErrorType } from "@sinclair/typebox/value"

const reservedIds = new Set(["trigger", "condition"])
const idPattern = /^[a-z][a-z0-9_]{0,63}$/
const checkedAfterSubstitution = new Set([
  ValueErrorType.StringFormat,
  ValueErrorType.StringPattern
])

const messageOf = (problem: GraphProblem) => {
  switch (problem.code) {
    case "malformedReference":
      return `${problem.reference} is not a reference like {{ node.key }}`
    case "notBefore":
      return `${problem.reference} refers to "${problem.node}", which doesn't run before this step`
    case "unknownNode":
      return `${problem.reference} refers to an unknown step "${problem.node}"`
    case "unknownKey":
    case "noKeys":
      return `${problem.reference}: "${problem.node}" publishes ${problem.keys.join(", ") || "nothing"}`
    case "leftNeedsReference":
      return "The condition must compare a reference"
    case "rightHasReference":
      return "The compared value can't hold a reference"
  }
}

export const validateGraph = (
  graph: Graph,
  registry: Registry
): ValidationError[] => {
  const errors: ValidationError[] = []
  const report = (nodeId: string, field: string | null, message: string) =>
    errors.push({ nodeId, field, message })

  const nodeIds = nodeIdsOf(graph)
  const publishes: Publishes = (kind, type) =>
    (kind === "action" ? registry.actions : registry.reactions).get(type)
      ?.publishes ?? null
  const seen = new Set<string>()
  if (graph.trigger.id !== "trigger")
    report(
      "trigger",
      null,
      `The trigger's id is "${graph.trigger.id}" but must be "trigger"`
    )
  for (const { id } of reactionsOf(graph)) {
    if (!idPattern.test(id))
      report(
        id,
        null,
        `The id "${id}" must start with a lowercase letter and hold at most 64 lowercase letters, digits or _`
      )
    else if (reservedIds.has(id)) report(id, null, `The id "${id}" is reserved`)
    else if (seen.has(id)) report(id, null, `The id "${id}" is used twice`)
    seen.add(id)
  }

  const checkParams = (
    nodeId: string,
    schema: TObject,
    params: Record<string, unknown>,
    scope: readonly ScopeEntry[]
  ) => {
    for (const field of Object.keys(params))
      if (!Object.hasOwn(schema.properties, field))
        report(nodeId, field, "Unknown parameter")
    const reported = new Set<string>()
    for (const error of Value.Errors(schema, params)) {
      const field = error.path.split("/")[1]
      if (!field) {
        report(nodeId, null, error.message)
        continue
      }
      if (reported.has(field)) continue
      const withReference = hasReference(params[field])
      const isText = schema.properties[field]?.type === "string"
      if (withReference && isText && checkedAfterSubstitution.has(error.type))
        continue
      reported.add(field)
      report(
        nodeId,
        field,
        withReference && !isText
          ? "References are only allowed in text parameters"
          : error.message
      )
    }
    for (const [field, value] of Object.entries(params))
      if (typeof value === "string" && Object.hasOwn(schema.properties, field))
        for (const problem of checkReferences(value, scope, nodeIds))
          report(nodeId, field, messageOf(problem))
  }

  const checkList = (list: ListName) =>
    nodesIn(graph, list).forEach((node, index) => {
      const type = registry.reactions.get(node.type)
      if (type)
        checkParams(
          node.id,
          type.parameters,
          node.params,
          scopeAt(graph, publishes, { kind: "node", place: { list, index } })
        )
      else report(node.id, null, `Unknown REAction "${node.type}"`)
    })

  const trigger = registry.actions.get(graph.trigger.type)
  if (trigger)
    checkParams("trigger", trigger.parameters, graph.trigger.params, [])
  else report("trigger", null, `Unknown Action "${graph.trigger.type}"`)

  checkList("steps")

  const { condition } = graph
  if (condition) {
    const scope = scopeAt(graph, publishes, { kind: "condition" })
    for (const { field, problem } of checkCondition(condition, scope, nodeIds))
      report("condition", field, messageOf(problem))
    checkList("ifTrue")
    checkList("ifFalse")
  }

  return errors
}
