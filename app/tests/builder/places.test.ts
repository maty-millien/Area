import { describe, expect, test } from "bun:test"

import { removeCondition } from "../../src/features/builder/graph"
import {
  branchSize,
  neighbourAfterRemoval,
  placeOf
} from "../../src/features/builder/places"
import { demo } from "./fixture"

describe("placeOf", () => {
  test("numbers each list from 1", () => {
    expect(placeOf(demo(), "trigger")).toEqual({ kind: "trigger" })
    expect(placeOf(demo(), "node_1")).toEqual({
      kind: "step",
      list: "steps",
      number: 1,
      total: 1
    })
    expect(placeOf(demo(), "node_3")).toEqual({
      kind: "step",
      list: "ifTrue",
      number: 2,
      total: 2
    })
  })

  test("is null for what isn't in the workflow", () => {
    expect(placeOf(demo(), "node_9")).toBeNull()
    expect(placeOf(removeCondition(demo()), "condition")).toBeNull()
    expect(placeOf(demo(), "condition")).toEqual({ kind: "condition" })
  })
})

describe("neighbourAfterRemoval", () => {
  test("prefers the next node, then the previous one", () => {
    expect(neighbourAfterRemoval(demo(), "node_2")).toBe("node_3")
    expect(neighbourAfterRemoval(demo(), "node_3")).toBe("node_2")
    expect(neighbourAfterRemoval(demo(), "node_1")).toBeNull()
  })
})

describe("branchSize", () => {
  test("counts the steps of both branches", () => {
    expect(branchSize(demo())).toBe(2)
    expect(branchSize(removeCondition(demo()))).toBe(0)
  })
})
