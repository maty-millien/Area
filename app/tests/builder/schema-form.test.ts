import { describe, expect, test } from "bun:test"

import { findType } from "../../src/features/builder/catalog"
import {
  type FieldSpec,
  fieldsOf,
  parseField
} from "../../src/features/builder/schema-form"
import { catalog } from "./fixture"

const fields = (kind: "action" | "reaction", id: string) =>
  fieldsOf(findType(catalog, kind, id)?.type.parameters)

const field = (kind: "action" | "reaction", id: string, name: string) => {
  const spec = fields(kind, id).find(candidate => candidate.name === name)
  if (!spec) throw new Error(`${id} has no ${name}`)
  return spec
}

describe("fieldsOf", () => {
  test("reads every parameter of every node in about.json", () => {
    for (const { type } of [
      ...catalog.actions.values(),
      ...catalog.reactions.values()
    ]) {
      const { properties } = type.parameters
      const names = Object.keys(
        typeof properties === "object" && properties !== null ? properties : {}
      )
      expect(fieldsOf(type.parameters).map(spec => spec.name)).toEqual(names)
    }
  })

  test("keeps the constraints the forms check", () => {
    expect(field("action", "timer.every_n_minutes", "minutes")).toEqual({
      name: "minutes",
      kind: "integer",
      required: true,
      acceptsReferences: false,
      format: null,
      pattern: null,
      minimum: 1,
      maximum: null,
      maxLength: null
    })
    expect(field("action", "ical.new_event", "url").format).toBe("uri")
    expect(field("action", "timer.daily", "time").pattern).not.toBeNull()
    expect(field("action", "weather.rain_tomorrow", "latitude").kind).toBe(
      "number"
    )
    expect(
      field("reaction", "discord.post_message", "content").acceptsReferences
    ).toBe(true)
    expect(field("reaction", "discord.post_message", "content").maxLength).toBe(
      2000
    )
  })

  test("ignores what isn't an object schema", () => {
    expect(fieldsOf(null)).toEqual([])
    expect(fieldsOf({ type: "object" })).toEqual([])
  })
})

describe("parseField", () => {
  const minutes = field("action", "timer.every_n_minutes", "minutes")
  const time = field("action", "timer.daily", "time")
  const url = field("action", "ical.new_event", "url")
  const start = field("reaction", "gcalendar.create_event", "start")
  const latitude = field("action", "weather.rain_tomorrow", "latitude")
  const optional: FieldSpec = { ...minutes, required: false }

  test("converts numbers to the schema's type", () => {
    expect(parseField(minutes, " 15 ")).toEqual({ ok: true, value: 15 })
    expect(parseField(latitude, "48.85")).toEqual({ ok: true, value: 48.85 })
    expect(parseField(latitude, "-2")).toEqual({ ok: true, value: -2 })
  })

  test("refuses what the schema refuses, and keeps the typed text", () => {
    expect(parseField(minutes, "1.5")).toEqual({
      ok: false,
      value: "1.5",
      problem: { code: "integer" }
    })
    expect(parseField(minutes, "0")).toMatchObject({
      problem: { code: "minimum", limit: 1 }
    })
    expect(parseField(latitude, "north")).toMatchObject({
      problem: { code: "number" }
    })
    expect(parseField(time, "25:00")).toMatchObject({
      problem: { code: "pattern" }
    })
    expect(parseField(url, "planning.ics")).toMatchObject({
      problem: { code: "format", format: "uri" }
    })
    expect(parseField(start, "tomorrow")).toMatchObject({
      problem: { code: "format", format: "date-time" }
    })
  })

  test("accepts valid formats", () => {
    expect(parseField(time, "08:30").ok).toBe(true)
    expect(parseField(url, "https://example.com/a.ics").ok).toBe(true)
    expect(parseField(start, "2026-12-20T09:00:00+01:00").ok).toBe(true)
  })

  test("requires required fields and leaves out empty optional ones", () => {
    expect(parseField(minutes, "  ")).toMatchObject({
      problem: { code: "required" }
    })
    expect(parseField(optional, "")).toEqual({ ok: true, value: undefined })
  })

  test("allows references in text only, and checks their format at run time", () => {
    expect(parseField(minutes, "{{ trigger.time }}")).toMatchObject({
      problem: { code: "referenceNotText" }
    })
    expect(parseField(start, "{{ trigger.start }}")).toEqual({
      ok: true,
      value: "{{ trigger.start }}"
    })
  })
})
