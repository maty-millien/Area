import { describe, expect, test } from "bun:test"

import {
  htmlAsNotFound,
  isAreaAnswer,
  normalizeServerAddress,
  storagePrefixFor
} from "@/src/api/server-address"

describe("storagePrefixFor", () => {
  test("only keeps characters SecureStore accepts in a key", () => {
    expect(storagePrefixFor("https://area.example.com:8443/api")).toBe(
      "area_area.example.com_8443_api"
    )
  })

  test("gives each server its own prefix", () => {
    expect(storagePrefixFor("http://10.0.2.2:8080")).not.toBe(
      storagePrefixFor("http://10.0.2.2:8081")
    )
  })

  test("never shares an https session with the same address over http", () => {
    expect(storagePrefixFor("http://area.example.com")).not.toBe(
      storagePrefixFor("https://area.example.com")
    )
  })
})

describe("normalizeServerAddress", () => {
  test("keeps a full address", () => {
    expect(normalizeServerAddress("https://area.example.com")).toBe(
      "https://area.example.com"
    )
  })

  test.each(["10.0.2.2:8080", "192.168.1.20", "localhost:8080"])(
    "adds http to the local address %p",
    input => {
      expect(normalizeServerAddress(input)).toBe(`http://${input}`)
    }
  )

  test.each([
    "area.example.com",
    "area.example.com:8443/api",
    "10.example.com"
  ])("adds https to the domain name %p", input => {
    expect(normalizeServerAddress(input)).toBe(`https://${input}`)
  })

  test("trims spaces and trailing slashes", () => {
    expect(normalizeServerAddress("  http://localhost:8080/// ")).toBe(
      "http://localhost:8080"
    )
  })

  test("keeps a path prefix", () => {
    expect(normalizeServerAddress("https://example.com/area/")).toBe(
      "https://example.com/area"
    )
  })

  test("lowercases the host", () => {
    expect(normalizeServerAddress("HTTP://LocalHost:8080")).toBe(
      "http://localhost:8080"
    )
  })

  test.each([
    "",
    "   ",
    "ftp://example.com",
    "http://",
    "http://example.com/?x=1",
    "http://example.com/#top",
    "http://user:pass@example.com",
    "http://exa mple.com"
  ])("rejects %p", input => {
    expect(normalizeServerAddress(input)).toBeNull()
  })
})

describe("isAreaAnswer", () => {
  test("accepts the catalogue of an AREA server", () => {
    expect(
      isAreaAnswer({ schemaVersion: 1, server: { services: [] } })
    ).toBeTrue()
  })

  test.each([
    ["an HTML page", "<!doctype html><html></html>"],
    ["an empty answer", null],
    ["another JSON", { name: "other" }],
    ["a missing version", { server: { services: [] } }],
    ["a missing server", { schemaVersion: 1, server: null }],
    ["missing services", { schemaVersion: 1, server: {} }]
  ])("refuses %s", (_, answer) => {
    expect(isAreaAnswer(answer)).toBeFalse()
  })
})

describe("htmlAsNotFound", () => {
  const html = { "content-type": "text/html; charset=utf-8" }

  test("turns a page served for any path into a 404", () => {
    const page = new Response("<!doctype html>", { headers: html })
    expect(htmlAsNotFound(page).status).toBe(404)
  })

  test("keeps JSON answers and the status of an HTML error", () => {
    const json = Response.json(null)
    const badGateway = new Response("", { status: 502, headers: html })
    expect(htmlAsNotFound(json)).toBe(json)
    expect(htmlAsNotFound(badGateway)).toBe(badGateway)
  })
})
