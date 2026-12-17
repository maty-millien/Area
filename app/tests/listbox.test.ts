import { describe, expect, test } from "bun:test"

import { nextIndex, typeahead } from "../src/features/builder/listbox-model"

describe("nextIndex", () => {
  test("moves one option and stops at the ends", () => {
    expect(nextIndex("ArrowDown", 0, 3)).toBe(1)
    expect(nextIndex("ArrowDown", 2, 3)).toBe(2)
    expect(nextIndex("ArrowUp", 1, 3)).toBe(0)
    expect(nextIndex("ArrowUp", 0, 3)).toBe(0)
  })

  test("jumps with Home and End", () => {
    expect(nextIndex("Home", 2, 3)).toBe(0)
    expect(nextIndex("End", 0, 3)).toBe(2)
  })

  test("ignores other keys and empty lists", () => {
    expect(nextIndex("ArrowRight", 0, 3)).toBeNull()
    expect(nextIndex("ArrowDown", 0, 0)).toBeNull()
  })
})

describe("typeahead", () => {
  const labels = ["Gmail", "GitHub", "Discord", "Google Calendar"]

  test("goes to the next option starting with the letter", () => {
    expect(typeahead(labels, 0, "g")).toBe(1)
    expect(typeahead(labels, 1, "G")).toBe(3)
    expect(typeahead(labels, 3, "g")).toBe(0)
    expect(typeahead(labels, 0, "d")).toBe(2)
  })

  test("ignores keys that aren't a letter, and letters nothing starts with", () => {
    expect(typeahead(labels, 0, "z")).toBeNull()
    expect(typeahead(labels, 0, " ")).toBeNull()
    expect(typeahead(labels, 0, "Enter")).toBeNull()
  })
})
