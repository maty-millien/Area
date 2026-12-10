import { describe, expect, test } from "bun:test"

import { toRequestError } from "../src/lib/request-error"

describe("toRequestError", () => {
  test("a failed fetch means the server is unreachable", () => {
    expect(
      toRequestError({ status: 503, value: new TypeError("fetch failed") })
    ).toEqual({ kind: "unreachable" })
  })

  test("an answer from the server keeps its status", () => {
    expect(
      toRequestError({ status: 404, value: { message: "Workflow not found" } })
    ).toEqual({ kind: "status", status: 404 })
  })

  test("a missing status means the server is unreachable", () => {
    expect(toRequestError({ status: undefined, value: null })).toEqual({
      kind: "unreachable"
    })
  })
})
