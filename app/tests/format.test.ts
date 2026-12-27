import { afterAll, beforeAll, describe, expect, test } from "bun:test"

import { createInstance } from "i18next"

import en from "@/src/i18n/locales/en.json"
import fr from "@/src/i18n/locales/fr.json"
import {
  formatDateTime,
  formatDuration,
  formatRelative
} from "@/src/lib/format"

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

describe("formatRelative", () => {
  const now = Date.parse("2026-12-16T12:00:00.000Z")
  const i18n = createInstance()
  const missingOnAndroid = Intl.RelativeTimeFormat

  beforeAll(async () => {
    Reflect.deleteProperty(Intl, "RelativeTimeFormat")
    await i18n.init({
      resources: { en: { translation: en }, fr: { translation: fr } }
    })
  })

  afterAll(() => {
    Object.assign(Intl, { RelativeTimeFormat: missingOnAndroid })
  })

  test.each([
    ["2026-12-16T12:00:20.000Z", "now", "maintenant"],
    ["2026-12-16T11:59:30.000Z", "now", "maintenant"],
    ["2026-12-16T11:59:10.000Z", "50 seconds ago", "il y a 50 secondes"],
    ["2026-12-16T11:59:00.000Z", "1 minute ago", "il y a 1 minute"],
    ["2026-12-16T11:55:00.000Z", "5 minutes ago", "il y a 5 minutes"],
    ["2026-12-16T11:00:00.000Z", "1 hour ago", "il y a 1 heure"],
    ["2026-12-16T09:00:00.000Z", "3 hours ago", "il y a 3 heures"],
    ["2026-12-15T12:00:00.000Z", "yesterday", "hier"],
    ["2026-12-13T12:00:00.000Z", "3 days ago", "il y a 3 jours"],
    ["2026-12-09T12:00:00.000Z", "last week", "la semaine dernière"],
    ["2026-11-25T12:00:00.000Z", "3 weeks ago", "il y a 3 semaines"],
    ["2026-11-14T12:00:00.000Z", "last month", "le mois dernier"],
    ["2026-07-16T12:00:00.000Z", "5 months ago", "il y a 5 mois"],
    ["2025-12-10T12:00:00.000Z", "last year", "l’année dernière"],
    ["2023-12-16T12:00:00.000Z", "3 years ago", "il y a 3 ans"]
  ])("reads %s in English and French", (iso, english, french) => {
    expect(formatRelative(iso, i18n.getFixedT("en"), now)).toBe(english)
    expect(formatRelative(iso, i18n.getFixedT("fr"), now)).toBe(french)
  })
})

describe("formatDateTime", () => {
  test("follows the language", () => {
    const iso = "2026-12-01T10:00:00.000Z"
    expect(formatDateTime(iso, "fr")).not.toBe(formatDateTime(iso, "en"))
  })
})
