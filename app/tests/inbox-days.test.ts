import { describe, expect, test } from "bun:test"

import { dayName, groupByDay } from "../src/components/inbox-days"

const words = { today: "Today", yesterday: "Yesterday" }
const now = new Date(2026, 11, 16, 15, 0)

describe("groupByDay", () => {
  test("keeps the order and splits on local days", () => {
    const days = groupByDay([
      { id: "a", createdAt: new Date(2026, 11, 16, 14).toISOString() },
      { id: "b", createdAt: new Date(2026, 11, 16, 1).toISOString() },
      { id: "c", createdAt: new Date(2026, 11, 15, 23).toISOString() }
    ])
    expect(days.map(day => day.items.map(item => item.id))).toEqual([
      ["a", "b"],
      ["c"]
    ])
  })
})

describe("dayName", () => {
  test("names today and yesterday", () => {
    expect(dayName(new Date(2026, 11, 16, 1), "en", words, now)).toBe("Today")
    expect(dayName(new Date(2026, 11, 15, 23), "en", words, now)).toBe(
      "Yesterday"
    )
  })

  test("spells older days with a capital", () => {
    expect(dayName(new Date(2026, 11, 14), "fr", words, now)).toBe(
      "Lundi 14 décembre"
    )
  })

  test("adds the year when it differs", () => {
    expect(dayName(new Date(2025, 0, 2), "en", words, now)).toBe(
      "Thursday, January 2, 2025"
    )
  })
})
