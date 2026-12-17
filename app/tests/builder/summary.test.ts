import { describe, expect, test } from "bun:test"

import { findType } from "../../src/features/builder/catalog"
import { fieldsOf } from "../../src/features/builder/schema-form"
import {
  readableText,
  singleReference,
  summaryItems,
  usedValues
} from "../../src/features/builder/summary"
import { catalog } from "./fixture"

const nameOf = (node: string, key: string) => `${key} of ${node}`

describe("readableText", () => {
  test("replaces each reference with its name and folds whitespace", () => {
    expect(
      readableText("Run {{ trigger.branch }}\n {{trigger.run_url}}", nameOf)
    ).toBe("Run branch of trigger run_url of trigger")
  })

  test("keeps a malformed reference as written", () => {
    expect(readableText("{{ nope }}", nameOf)).toBe("{{ nope }}")
  })
})

describe("summaryItems", () => {
  const fields = fieldsOf(
    findType(catalog, "reaction", "github.create_issue")?.type.parameters
  )

  test("lists filled fields in the schema's order, up to the limit", () => {
    expect(
      summaryItems(
        fields,
        { body: "{{ trigger.run_url }}", repository: "team/app", title: " " },
        nameOf
      )
    ).toEqual([
      { field: "repository", value: "team/app" },
      { field: "body", value: "run_url of trigger" }
    ])
    expect(
      summaryItems(
        fields,
        { repository: "a/b", title: "T", body: "B" },
        nameOf,
        2
      ).map(item => item.field)
    ).toEqual(["repository", "title"])
  })

  test("leaves out parameters the type doesn't have", () => {
    expect(summaryItems(fields, { gone: "x" }, nameOf)).toEqual([])
  })
})

describe("usedValues", () => {
  test("lists each reference once, in order, without malformed ones", () => {
    expect(
      usedValues(
        "{{ a.b }} {{ c.d }} {{ a.b }} {{ broken }} {{  c.d  }} {{ a.e }}"
      )
    ).toEqual([
      { node: "a", key: "b" },
      { node: "c", key: "d" },
      { node: "a", key: "e" }
    ])
  })
})

describe("singleReference", () => {
  test("accepts one reference alone, with spaces around", () => {
    expect(singleReference(" {{ trigger.time }} ")).toMatchObject({
      node: "trigger",
      key: "time"
    })
  })

  test("refuses text, several references or a malformed one", () => {
    expect(singleReference("")).toBeNull()
    expect(singleReference("at {{ trigger.time }}")).toBeNull()
    expect(singleReference("{{ a.b }}{{ c.d }}")).toBeNull()
    expect(singleReference("{{ nope }}")).toBeNull()
  })
})
