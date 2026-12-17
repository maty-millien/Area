import { describe, expect, test } from "bun:test"

import {
  catalogLabels,
  findType,
  humanize,
  publishedKeys
} from "../../src/features/builder/catalog"
import { fromServer, issuesAt } from "../../src/features/builder/errors"
import { about, catalog } from "./fixture"

const count = (pick: "actions" | "reactions") =>
  about.server.services.reduce(
    (total, service) => total + service[pick].length,
    0
  )

describe("toCatalog", () => {
  test("indexes every Action and REAction of about.json by id", () => {
    expect(catalog.actions.size).toBe(count("actions"))
    expect(catalog.reactions.size).toBe(count("reactions"))
    expect(
      findType(catalog, "reaction", "github.create_issue")?.service.id
    ).toBe("github")
    expect(findType(catalog, "action", "github.create_issue")).toBeUndefined()
    expect(publishedKeys(catalog, "action", "nope")).toBeNull()
  })
})

describe("catalogLabels", () => {
  const entry = findType(catalog, "reaction", "discord.post_message")
  if (!entry) throw new Error("Discord posts messages")
  const { service, type } = entry

  test("uses a translation when there is one", () => {
    const labels = catalogLabels(key =>
      key === "catalog.discord.post_message.params.channelId"
        ? "Salon"
        : undefined
    )
    expect(labels.param(type, "channelId")).toBe("Salon")
  })

  test("falls back to the server's text, so a new node needs no translation", () => {
    const labels = catalogLabels(() => {})
    expect(labels.service(service)).toBe(service.name)
    expect(labels.type(type)).toBe(type.name)
    expect(labels.description(type)).toBe(type.description)
    expect(labels.param(type, "channelId")).toBe("Channel id")
    expect(labels.key(type, "message_id")).toBe("Message id")
  })

  test("humanizes camelCase and snake_case names", () => {
    expect(humanize("durationMinutes")).toBe("Duration minutes")
    expect(humanize("run_url")).toBe("Run url")
    expect(humanize("to")).toBe("To")
  })
})

describe("server issues", () => {
  test("are read from the workflow's 422 body", () => {
    const issues = fromServer({
      message: "Invalid workflow",
      errors: [
        { nodeId: "node_1", field: "content", message: "Bad" },
        { nodeId: "trigger", field: null, message: "Unknown" },
        { nodeId: 3, field: null, message: "Not an issue" }
      ]
    })
    expect(issues).toEqual([
      {
        nodeId: "node_1",
        field: "content",
        code: "server",
        values: { message: "Bad" }
      },
      {
        nodeId: "trigger",
        field: null,
        code: "server",
        values: { message: "Unknown" }
      }
    ])
    expect(issuesAt(issues ?? [], "trigger", null)).toHaveLength(1)
    expect(issuesAt(issues ?? [], "node_1", null)).toHaveLength(0)
  })

  test("aren't guessed from another 422 body", () => {
    expect(fromServer({ type: "validation", on: "body" })).toBeNull()
    expect(fromServer("Invalid")).toBeNull()
  })
})
