import { findReferences, hasReference } from "server/references"

import type { Graph } from "../api/types"
import { type Catalog, findType, type NodeKind } from "./catalog"
import type { Issue, IssueCode } from "./errors"
import { allNodes, type Draft, type DraftNode, type Params } from "./graph"
import { referencesNode } from "./references"
import { fieldsOf, parseField } from "./schema-form"
import { type ScopeEntry, scopeOf } from "./scope"

// Converts the draft into the graph the server stores, and lists what the
// server would refuse, before sending it. The rules mirror
// server/src/workflows/validate.ts, and tests/builder/check.test.ts runs both
// on the same drafts. The server stays the authority: its 422 answer is shown
// as it comes (errors.ts), so a rule only the server knows still reaches the
// user.

type Checked = { name: string; graph: Graph; issues: Issue[] }

export const checkDraft = (draft: Draft, catalog: Catalog): Checked => {
  const issues: Issue[] = []
  const report = (
    nodeId: string | null,
    field: string | null,
    code: IssueCode,
    values: Issue["values"] = {}
  ) => issues.push({ nodeId, field, code, values })

  const name = draft.name.trim()
  if (name === "") report(null, "name", "required")

  const allIds = new Set(["trigger", ...allNodes(draft).map(node => node.id)])

  const checkText = (
    nodeId: string,
    field: string,
    text: string,
    scope: readonly ScopeEntry[]
  ) => {
    const byNode = new Map(scope.map(entry => [entry.nodeId, entry]))
    for (const { raw, node, key } of findReferences(text)) {
      if (!node) {
        report(nodeId, field, "malformedReference", { reference: raw })
        continue
      }
      const entry = byNode.get(node)
      if (!entry)
        report(nodeId, field, allIds.has(node) ? "notBefore" : "unknownNode", {
          reference: raw,
          node
        })
      else if (entry.keys && !entry.keys.includes(key))
        report(nodeId, field, entry.keys.length > 0 ? "unknownKey" : "noKeys", {
          reference: raw,
          node,
          keys: entry.keys.join(", ")
        })
    }
  }

  const convertParams = (
    nodeId: string,
    kind: NodeKind,
    type: string,
    params: Params,
    scope: readonly ScopeEntry[]
  ): Record<string, unknown> => {
    const entry = findType(catalog, kind, type)
    if (!entry) {
      report(nodeId, null, type === "" ? "chooseType" : "unknownType", { type })
      return { ...params }
    }
    // Only the schema's fields are sent: a value left from a parameter the
    // node type no longer has would be refused, and the form can't show it.
    const converted: Record<string, unknown> = {}
    for (const spec of fieldsOf(entry.type.parameters)) {
      const parsed = parseField(spec, params[spec.name] ?? "")
      if (!parsed.ok) {
        const { code, ...values } = parsed.problem
        report(nodeId, spec.name, code, values)
        converted[spec.name] = parsed.value
        continue
      }
      if (parsed.value === undefined) continue
      converted[spec.name] = parsed.value
      if (spec.acceptsReferences && typeof parsed.value === "string")
        checkText(nodeId, spec.name, parsed.value, scope)
    }
    return converted
  }

  const trigger = {
    id: "trigger",
    type: draft.trigger.type,
    params: convertParams(
      "trigger",
      "action",
      draft.trigger.type,
      draft.trigger.params,
      []
    )
  }

  const toReaction = (node: DraftNode) => ({
    id: node.id,
    type: node.type,
    params: convertParams(
      node.id,
      "reaction",
      node.type,
      node.params,
      scopeOf(draft, catalog, { kind: "node", id: node.id }) ?? []
    )
  })

  const steps = draft.steps.map(toReaction)

  const { condition } = draft
  if (!condition) return { name, graph: { trigger, steps }, issues }

  if (!hasReference(condition.left))
    report("condition", "left", "leftNeedsReference")
  checkText(
    "condition",
    "left",
    condition.left,
    scopeOf(draft, catalog, { kind: "condition" }) ?? []
  )
  if (hasReference(condition.right))
    report("condition", "right", "rightHasReference")

  return {
    name,
    graph: {
      trigger,
      steps,
      condition: {
        left: condition.left,
        operator: condition.operator,
        right: condition.right,
        ifTrue: condition.ifTrue.map(toReaction),
        ifFalse: condition.ifFalse.map(toReaction)
      }
    },
    issues
  }
}

// The fields that read a node's values, so removing that node can first say
// what it will break.
export const fieldsReferencing = (draft: Draft, nodeId: string) => {
  const fields: { nodeId: string; field: string }[] = []
  for (const node of allNodes(draft))
    for (const [field, text] of Object.entries(node.params))
      if (referencesNode(text, nodeId)) fields.push({ nodeId: node.id, field })
  if (draft.condition && referencesNode(draft.condition.left, nodeId))
    fields.push({ nodeId: "condition", field: "left" })
  return fields
}
