import { expect, test } from "bun:test"

import { describeFailure } from "@/src/features/auth/failures"

test("a malformed email points to its field", () => {
  expect(describeFailure({ code: "VALIDATION_ERROR", status: 400 })).toEqual({
    field: "email",
    title: "auth.failure.invalidEmail"
  })
})

test("too many attempts ask to wait", () => {
  expect(describeFailure({ status: 429 })).toEqual({ title: "auth.slowDown" })
})

test("an unknown error never shows the server's English message", () => {
  const error = { code: "SOMETHING_NEW", message: "Raw message", status: 500 }
  expect(describeFailure(error)).toEqual({
    title: "auth.failure.unknown",
    body: "auth.failure.unknownBody"
  })
})
