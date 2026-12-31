import { describe, expect, test } from "bun:test"

import {
  groupServices,
  readConnectionOutcome,
  readConnectionOutcomeFromUrl
} from "@/src/features/settings/connections"

describe("readConnectionOutcome", () => {
  test("no query means no outcome", () => {
    expect(readConnectionOutcome({})).toBeNull()
  })

  test("connected gives the service", () => {
    expect(readConnectionOutcome({ connected: "github" })).toEqual({
      kind: "connected",
      serviceId: "github"
    })
  })

  test("a refused consent reads as cancelled", () => {
    expect(readConnectionOutcome({ error: "access_denied" })).toEqual({
      kind: "failed",
      reason: "cancelled"
    })
  })

  test("a failed token exchange has its own reason", () => {
    expect(readConnectionOutcome({ error: ["exchange_failed"] })).toEqual({
      kind: "failed",
      reason: "exchange"
    })
  })

  test("an unknown error stays generic and wins over connected", () => {
    expect(
      readConnectionOutcome({ error: "server_error", connected: "gmail" })
    ).toEqual({ kind: "failed", reason: "unknown" })
  })
})

describe("readConnectionOutcomeFromUrl", () => {
  test("reads the query of a deep link", () => {
    expect(
      readConnectionOutcomeFromUrl("area://settings?connected=discord#x")
    ).toEqual({ kind: "connected", serviceId: "discord" })
  })

  test("decodes values", () => {
    expect(
      readConnectionOutcomeFromUrl(
        "exp://host/--/settings?error=missing%5Fcode"
      )
    ).toEqual({ kind: "failed", reason: "cancelled" })
  })

  test("a link without query has no outcome", () => {
    expect(readConnectionOutcomeFromUrl("area://settings")).toBeNull()
  })
})

describe("groupServices", () => {
  const google = { id: "google", name: "Google" }
  const acme = { id: "acme", name: "Acme" }

  test("groups by the provider the server gives, and leaves out the services without one", () => {
    expect(
      groupServices([
        { id: "gmail", provider: google },
        { id: "timer" },
        { id: "acme_mail", provider: acme },
        { id: "gcalendar", provider: google },
        { id: "google_new", provider: google },
        { id: "acme_files", provider: acme }
      ]).map(({ id, name, services }) => [
        id,
        name,
        services.map(service => service.id)
      ])
    ).toEqual([
      ["google", "Google", ["gmail", "gcalendar", "google_new"]],
      ["acme", "Acme", ["acme_mail", "acme_files"]]
    ])
  })
})
