import { describe, expect, test } from "bun:test"

import { checkDraft } from "../../src/builder/check"
import {
  addCondition,
  addReaction,
  allNodes,
  canMove,
  type Draft,
  emptyDraft,
  fromWorkflow,
  listNames,
  listOf,
  locate,
  moveReaction,
  removeCondition,
  removeReaction,
  setReactionType,
  setTrigger,
  setTriggerParam
} from "../../src/builder/graph"
import { nextNumberAfter } from "../../src/builder/ids"
import { catalog, demo } from "./fixture"

const add = (draft: Draft, list: "steps" | "ifTrue" | "ifFalse", at = 99) => {
  const added = addReaction(draft, { list, index: at }, "discord.post_message")
  if (!added) throw new Error(`No ${list} list`)
  return added
}

const ids = (nodes: readonly { id: string }[] | null) =>
  (nodes ?? []).map(node => node.id)

describe("ids", () => {
  test("continue after the highest node_N", () => {
    expect(nextNumberAfter(["node_2", "custom", "node_10", "node_x"])).toBe(11)
    expect(nextNumberAfter([])).toBe(1)
  })

  test("are never given again after a removal", () => {
    const first = add(emptyDraft(), "steps")
    const second = add(first.draft, "steps")
    const removed = removeReaction(second.draft, second.id)
    expect(add(removed, "steps").id).toBe("node_3")
  })

  test("continue after the ids of a loaded workflow", () => {
    expect(add(demo(), "steps").id).toBe("node_4")
  })
})

describe("fromWorkflow", () => {
  test("keeps parameters as the text a field shows", () => {
    const draft = fromWorkflow({
      name: "Every five minutes",
      graph: {
        trigger: {
          id: "trigger",
          type: "timer.every_n_minutes",
          params: { minutes: 5 }
        },
        steps: []
      }
    })
    expect(draft.trigger.params).toEqual({ minutes: "5" })
    expect(draft.condition).toBeNull()
  })

  test("gives back the same graph once checked", () => {
    const { graph, issues } = checkDraft(demo(), catalog)
    expect(issues).toEqual([])
    expect(fromWorkflow({ name: "Failed run", graph })).toEqual(demo())
  })
})

describe("adding and removing", () => {
  test("inserts at the place asked and clamps the index", () => {
    let draft = add(emptyDraft(), "steps").draft
    draft = add(draft, "steps", 0).draft
    draft = add(draft, "steps", -5).draft
    expect(ids(draft.steps)).toEqual(["node_3", "node_2", "node_1"])
  })

  test("refuses a branch while there is no condition", () => {
    expect(
      addReaction(emptyDraft(), { list: "ifTrue", index: 0 }, "x")
    ).toBeNull()
  })

  test("keeps at most one condition", () => {
    const once = add(addCondition(emptyDraft()), "ifFalse").draft
    expect(addCondition(once)).toBe(once)
    expect(once.condition?.ifFalse).toHaveLength(1)
  })

  test("removing the condition removes both branches", () => {
    const draft = removeCondition(demo())
    expect(draft.condition).toBeNull()
    expect(ids(allNodes(draft))).toEqual(["node_1"])
  })

  test("changing a type clears parameters that belonged to the old one", () => {
    const draft = setTrigger(
      setTriggerParam(demo(), "repository", "a/b"),
      "timer.daily"
    )
    expect(draft.trigger).toEqual({ type: "timer.daily", params: {} })
    const node = setReactionType(demo(), "node_1", "gmail.send_mail")
    expect(node.steps[0]?.params).toEqual({})
    expect(setReactionType(demo(), "node_1", "discord.post_message")).toEqual(
      demo()
    )
  })
})

describe("moving", () => {
  test("swaps with the neighbour inside the same list", () => {
    let draft = addCondition(emptyDraft())
    for (let count = 0; count < 3; count++) draft = add(draft, "ifTrue").draft
    draft = moveReaction(draft, "node_3", -1)
    expect(ids(draft.condition?.ifTrue ?? null)).toEqual([
      "node_1",
      "node_3",
      "node_2"
    ])
  })

  test("stops at the ends of a list instead of leaving it", () => {
    const draft = demo()
    expect(moveReaction(draft, "node_1", -1)).toBe(draft)
    expect(moveReaction(draft, "node_1", 1)).toBe(draft)
    expect(moveReaction(draft, "node_3", 1)).toBe(draft)
    expect(canMove(draft, "node_2", -1)).toBe(false)
    expect(canMove(draft, "node_2", 1)).toBe(true)
    expect(locate(draft, "node_3")).toEqual({ list: "ifTrue", index: 1 })
  })
})

const random = (seed: number) => () => {
  seed = (seed + 0x6d_2b_79_f5) | 0
  let value = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  value ^= value + Math.imul(value ^ (value >>> 7), 61 | value)
  return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
}

// Random edits, from a fixed seed so a failure replays. Whatever the order,
// the draft converts to a graph the server's format accepts: unique ids that
// match its pattern, the trigger first, one condition at most.
describe("any sequence of edits", () => {
  test("keeps a workflow the server can store", () => {
    const next = random(18)
    const pick = <T>(items: readonly T[]) =>
      items[Math.floor(next() * items.length)]
    const idPattern = /^[a-z][a-z0-9_]{0,63}$/

    for (let run = 0; run < 200; run++) {
      let draft = emptyDraft()
      for (let edit = 0; edit < 40; edit++) {
        const nodes = allNodes(draft)
        const node = pick(nodes)
        const list = pick(listNames) ?? "steps"
        const choice = Math.floor(next() * 6)
        if (choice === 0)
          draft =
            addReaction(
              draft,
              { list, index: Math.floor(next() * 5) },
              "gmail.send_mail"
            )?.draft ?? draft
        else if (choice === 1 && node) draft = removeReaction(draft, node.id)
        else if (choice === 2 && node)
          draft = moveReaction(draft, node.id, next() < 0.5 ? -1 : 1)
        else if (choice === 3) draft = addCondition(draft)
        else if (choice === 4 && next() < 0.3) draft = removeCondition(draft)
        else if (choice === 5) draft = setTrigger(draft, "timer.daily")
      }

      const { graph } = checkDraft(draft, catalog)
      const reactions = [
        ...graph.steps,
        ...(graph.condition?.ifTrue ?? []),
        ...(graph.condition?.ifFalse ?? [])
      ]
      const all = ["trigger", ...ids(reactions)]
      expect(new Set(all).size).toBe(all.length)
      for (const id of all) expect(idPattern.test(id)).toBe(true)
      expect(graph.trigger.id).toBe("trigger")
      expect(Object.keys(graph).toSorted()).toEqual(
        graph.condition
          ? ["condition", "steps", "trigger"]
          : ["steps", "trigger"]
      )
      for (const reaction of reactions)
        expect(Object.keys(reaction).toSorted()).toEqual([
          "id",
          "params",
          "type"
        ])
      expect(ids(listOf(draft, "steps"))).toEqual(ids(graph.steps))
    }
  })
})
