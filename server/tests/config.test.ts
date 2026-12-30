import { describe, expect, it } from "bun:test"

import { validateStartupConfig } from "@server/src/config"

const localEnv = {
  DATABASE_URL: "postgres://localhost/area",
  BETTER_AUTH_URL: "http://localhost:8081",
  BETTER_AUTH_SECRET: "synthetic-test-secret-for-configuration",
  CONNECTIONS_KEY: Buffer.alloc(32, 7).toString("base64")
}

describe("server startup configuration", () => {
  it("uses the default port and accepts disabled providers", () => {
    expect(
      validateStartupConfig({
        ...localEnv,
        BREVO_API_KEY: "",
        BREVO_EMAIL_SENDER: ""
      })
    ).toEqual({ port: 8080 })
  })

  it("accepts a complete configuration with a custom port", () => {
    expect(
      validateStartupConfig({
        ...localEnv,
        BETTER_AUTH_URL: "https://area.example",
        PORT: "8090",
        GOOGLE_CLIENT_ID: "google-id",
        GOOGLE_CLIENT_SECRET: "google-secret",
        GITHUB_CLIENT_ID: "github-id",
        GITHUB_CLIENT_SECRET: "github-secret",
        DISCORD_CLIENT_ID: "discord-id",
        DISCORD_CLIENT_SECRET: "discord-secret",
        DISCORD_BOT_TOKEN: "discord-token",
        BREVO_API_KEY: "brevo-key",
        BREVO_EMAIL_SENDER: "area@example.invalid"
      })
    ).toEqual({ port: 8090 })
  })

  it("names all missing required settings in one error", () => {
    expect(() => validateStartupConfig({})).toThrow(
      /DATABASE_URL[\s\S]*BETTER_AUTH_URL[\s\S]*BETTER_AUTH_SECRET[\s\S]*CONNECTIONS_KEY/
    )
  })

  it("rejects invalid URLs, keys, sender addresses and ports", () => {
    expect(() =>
      validateStartupConfig({
        ...localEnv,
        DATABASE_URL: "https://example.invalid",
        BETTER_AUTH_URL: "ftp://example.invalid",
        CONNECTIONS_KEY: "!".repeat(43),
        BREVO_API_KEY: "brevo-key",
        BREVO_EMAIL_SENDER: "invalid-address",
        PORT: "65536"
      })
    ).toThrow(
      /DATABASE_URL[\s\S]*BETTER_AUTH_URL[\s\S]*CONNECTIONS_KEY[\s\S]*BREVO_EMAIL_SENDER[\s\S]*PORT/
    )
  })

  it("rejects a public address that would break the OAuth callbacks", () => {
    for (const address of [
      "https://area.example/",
      "https://area.example/app",
      "https://user:password@area.example"
    ])
      expect(() =>
        validateStartupConfig({ ...localEnv, BETTER_AUTH_URL: address })
      ).toThrow("BETTER_AUTH_URL")
  })

  it("rejects a short session secret", () => {
    expect(() =>
      validateStartupConfig({
        ...localEnv,
        BETTER_AUTH_SECRET: "x".repeat(31)
      })
    ).toThrow("BETTER_AUTH_SECRET")
  })

  it("rejects incomplete provider settings without printing supplied values", () => {
    const sentinel = "synthetic-value-to-keep-out-of-errors"
    const validate = () =>
      validateStartupConfig({
        ...localEnv,
        BREVO_API_KEY: sentinel,
        GOOGLE_CLIENT_ID: sentinel,
        GITHUB_CLIENT_SECRET: sentinel,
        DISCORD_CLIENT_ID: sentinel,
        DISCORD_CLIENT_SECRET: sentinel
      })
    expect(validate).toThrow(
      /BREVO_EMAIL_SENDER[\s\S]*GOOGLE_CLIENT_SECRET[\s\S]*GITHUB_CLIENT_ID[\s\S]*DISCORD_BOT_TOKEN/
    )
    expect(validate).not.toThrow(sentinel)
  })
})
