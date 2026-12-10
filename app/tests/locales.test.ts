import { describe, expect, test } from "bun:test"

import { pickLanguage } from "../src/i18n/languages"
import en from "../src/i18n/locales/en.json"
import fr from "../src/i18n/locales/fr.json"

const entries = (value: unknown, prefix = ""): [string, unknown][] =>
  typeof value === "object" && value !== null
    ? Object.entries(value).flatMap(([key, child]) =>
        entries(child, prefix ? `${prefix}.${key}` : key)
      )
    : [[prefix, value]]

const placeholders = (text: unknown) =>
  String(text)
    .match(/{{\s*\w+\s*}}/g)
    ?.toSorted() ?? []

describe("locales", () => {
  const english = new Map(entries(en))
  const french = new Map(entries(fr))

  test("English and French have the same keys", () => {
    expect([...french.keys()].toSorted()).toEqual(
      [...english.keys()].toSorted()
    )
  })

  test("every value is a non-empty string", () => {
    for (const [key, value] of [...english, ...french])
      expect({
        key,
        ok: typeof value === "string" && value.trim() !== ""
      }).toEqual({
        key,
        ok: true
      })
  })

  test("both languages use the same placeholders", () => {
    for (const [key, value] of english)
      expect({ key, placeholders: placeholders(french.get(key)) }).toEqual({
        key,
        placeholders: placeholders(value)
      })
  })
})

describe("pickLanguage", () => {
  test("takes the first supported language", () => {
    expect(pickLanguage(["de", null, "fr", "en"])).toBe("fr")
  })

  test("falls back to English", () => {
    expect(pickLanguage(["de", undefined])).toBe("en")
  })
})
