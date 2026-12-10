import { describe, expect, test } from "bun:test"

import {
  normalizeServerAddress,
  storagePrefixFor
} from "../src/lib/server-address"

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
})

describe("normalizeServerAddress", () => {
  test("keeps a full address", () => {
    expect(normalizeServerAddress("https://area.example.com")).toBe(
      "https://area.example.com"
    )
  })

  test("adds http when the scheme is missing", () => {
    expect(normalizeServerAddress("10.0.2.2:8080")).toBe("http://10.0.2.2:8080")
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
