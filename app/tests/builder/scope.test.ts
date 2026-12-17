import { describe, expect, test } from "bun:test"

import { addReaction, setTrigger } from "../../src/features/builder/graph"
import { scopeOf } from "../../src/features/builder/scope"
import { catalog, demo } from "./fixture"

const nodesBefore = (target: Parameters<typeof scopeOf>[2]) =>
  scopeOf(demo(), catalog, target)?.map(entry => entry.nodeId) ?? null

describe("scopeOf", () => {
  test("the trigger can't reference anything", () => {
    expect(nodesBefore({ kind: "trigger" })).toEqual([])
  })

  test("a step sees the trigger and the steps above it", () => {
    expect(nodesBefore({ kind: "node", id: "node_1" })).toEqual(["trigger"])
  })

  test("the condition sees the trigger and every step", () => {
    expect(nodesBefore({ kind: "condition" })).toEqual(["trigger", "node_1"])
  })

  test("a branch sees the steps, then its own earlier nodes only", () => {
    expect(nodesBefore({ kind: "node", id: "node_3" })).toEqual([
      "trigger",
      "node_1",
      "node_2"
    ])
    const withFalse = addReaction(
      demo(),
      { list: "ifFalse", index: 0 },
      "discord.post_message"
    )
    expect(
      withFalse &&
        scopeOf(withFalse.draft, catalog, { kind: "node", id: withFalse.id })
    ).toEqual([
      {
        nodeId: "trigger",
        kind: "action",
        type: "github.workflow_run_failed",
        keys: ["branch", "commit", "author_email", "run_url"]
      },
      {
        nodeId: "node_1",
        kind: "reaction",
        type: "discord.post_message",
        keys: ["message_id"]
      }
    ])
  })

  test("lists no keys for a type the catalog doesn't have", () => {
    const [trigger] =
      scopeOf(setTrigger(demo(), "gone.action"), catalog, {
        kind: "condition"
      }) ?? []
    expect(trigger?.keys).toBeNull()
  })

  test("is null for a node that isn't in the workflow", () => {
    expect(nodesBefore({ kind: "node", id: "node_9" })).toBeNull()
  })
})
