import type { TObject } from "@sinclair/typebox"
import { Value, ValueErrorType } from "@sinclair/typebox/value"
import type { Registry } from "../services/registry"
import { findReferences, hasReference } from "./references"
import type { Graph, ReactionNode, ValidationError } from "./schemas"

type Scope = Map<string, readonly string[] | null>

const reservedIds = new Set(["trigger", "condition"])
const idPattern = /^[a-z][a-z0-9_]{0,63}$/
const checkedAfterSubstitution = new Set([
  ValueErrorType.StringFormat,
  ValueErrorType.StringPattern,
])

export const validateGraph = (
  graph: Graph,
  registry: Registry,
): ValidationError[] => {
  const errors: ValidationError[] = []
  const report = (nodeId: string, field: string | null, message: string) =>
    errors.push({ nodeId, field, message })

  const reactions = [
    ...graph.steps,
    ...(graph.condition?.ifTrue ?? []),
    ...(graph.condition?.ifFalse ?? []),
  ]
  const allIds = new Set(["trigger", ...reactions.map(node => node.id)])
  const seen = new Set<string>()
  if (graph.trigger.id !== "trigger")
    report(
      "trigger",
      null,
      `The trigger's id is "${graph.trigger.id}" but must be "trigger"`,
    )
  for (const { id } of reactions) {
    if (!idPattern.test(id))
      report(
        id,
        null,
        `The id "${id}" must start with a lowercase letter and hold at most 64 lowercase letters, digits or _`,
      )
    else if (reservedIds.has(id)) report(id, null, `The id "${id}" is reserved`)
    else if (seen.has(id)) report(id, null, `The id "${id}" is used twice`)
    seen.add(id)
  }

  const checkText = (
    nodeId: string,
    field: string,
    text: string,
    scope: Scope,
  ) => {
    for (const { raw, node, key } of findReferences(text)) {
      if (!node) {
        report(nodeId, field, `${raw} is not a reference like {{ node.key }}`)
        continue
      }
      const publishes = scope.get(node)
      if (publishes === undefined)
        report(
          nodeId,
          field,
          allIds.has(node)
            ? `${raw} refers to "${node}", which doesn't run before this step`
            : `${raw} refers to an unknown step "${node}"`,
        )
      else if (publishes && !publishes.includes(key))
        report(
          nodeId,
          field,
          `${raw}: "${node}" publishes ${publishes.join(", ") || "nothing"}`,
        )
    }
  }

  const checkParams = (
    nodeId: string,
    schema: TObject,
    params: Record<string, unknown>,
    scope: Scope,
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
          : error.message,
      )
    }
    for (const [field, value] of Object.entries(params))
      if (typeof value === "string" && Object.hasOwn(schema.properties, field))
        checkText(nodeId, field, value, scope)
  }

  const checkReactions = (nodes: ReactionNode[], scope: Scope) => {
    for (const node of nodes) {
      const type = registry.reactions.get(node.type)
      if (type) checkParams(node.id, type.parameters, node.params, scope)
      else report(node.id, null, `Unknown REAction "${node.type}"`)
      scope.set(node.id, type?.publishes ?? null)
    }
  }

  const trigger = registry.actions.get(graph.trigger.type)
  const scope: Scope = new Map([["trigger", trigger?.publishes ?? null]])
  if (trigger)
    checkParams("trigger", trigger.parameters, graph.trigger.params, new Map())
  else report("trigger", null, `Unknown Action "${graph.trigger.type}"`)

  checkReactions(graph.steps, scope)

  const { condition } = graph
  if (condition) {
    if (findReferences(condition.left).length === 0)
      report("condition", "left", "The condition must compare a reference")
    checkText("condition", "left", condition.left, scope)
    if (hasReference(condition.right))
      report("condition", "right", "The compared value can't hold a reference")
    checkReactions(condition.ifTrue, new Map(scope))
    checkReactions(condition.ifFalse, new Map(scope))
  }

  return errors
}
