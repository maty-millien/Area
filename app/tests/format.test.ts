import { describe, expect, test } from "bun:test"

import { formatDateTime, formatDuration } from "../src/lib/format"

describe("formatDuration", () => {
  test("shows milliseconds under one second", () => {
    expect(
      formatDuration(
        "2026-12-01T10:00:00.000Z",
        "2026-12-01T10:00:00.250Z",
        "en"
      )
    ).toBe("250 ms")
  })

  test("shows seconds with one decimal", () => {
    expect(
      formatDuration(
        "2026-12-01T10:00:00.000Z",
        "2026-12-01T10:00:02.340Z",
        "en"
      )
    ).toBe("2.3 sec")
  })

  test("uses the language's decimal separator", () => {
    expect(
      formatDuration(
        "2026-12-01T10:00:00.000Z",
        "2026-12-01T10:00:02.340Z",
        "fr"
      )
    ).toMatch(/^2,3\ss$/)
  })

  test("never goes below zero", () => {
    expect(
      formatDuration(
        "2026-12-01T10:00:01.000Z",
        "2026-12-01T10:00:00.000Z",
        "en"
      )
    ).toBe("0 ms")
  })
})

describe("formatDateTime", () => {
  test("follows the language", () => {
    const iso = "2026-12-01T10:00:00.000Z"
    expect(formatDateTime(iso, "fr")).not.toBe(formatDateTime(iso, "en"))
  })
})
