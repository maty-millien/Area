import { describe, expect, it } from "bun:test"

import { open, seal } from "@server/src/connections/crypto"

describe("connection token encryption", () => {
  it("gives back the token it sealed", () => {
    const sealed = seal("gho_secret", "user-1:github")
    expect(sealed.ciphertext.toString()).not.toContain("gho_secret")
    expect(open(sealed, "user-1:github")).toBe("gho_secret")
  })

  it("uses a new IV for each token", () => {
    const first = seal("gho_secret", "user-1:github")
    const second = seal("gho_secret", "user-1:github")
    expect(first.iv.equals(second.iv)).toBe(false)
    expect(first.ciphertext.equals(second.ciphertext)).toBe(false)
  })

  it("refuses an altered token", () => {
    const sealed = seal("gho_secret", "user-1:github")
    sealed.ciphertext[0] = (sealed.ciphertext[0] ?? 0) ^ 1
    expect(() => open(sealed, "user-1:github")).toThrow()
  })

  it("refuses a token moved to another user or service", () => {
    const sealed = seal("gho_secret", "user-1:github")
    expect(() => open(sealed, "user-2:github")).toThrow()
    expect(() => open(sealed, "user-1:discord")).toThrow()
  })

  it("refuses to run without a 32-byte key", () => {
    const key = process.env.CONNECTIONS_KEY
    process.env.CONNECTIONS_KEY = Buffer.alloc(16).toString("base64")
    try {
      expect(() => seal("gho_secret", "user-1:github")).toThrow(
        "CONNECTIONS_KEY"
      )
    } finally {
      process.env.CONNECTIONS_KEY = key
    }
  })
})
