import { describe, expect, test } from "bun:test"

import { findReferences } from "server/references"

import {
  formatReference,
  insertReference,
  referencesNode
} from "../../src/features/builder/references"

describe("findReferences", () => {
  test("reads back what the picker writes", () => {
    expect(findReferences(formatReference("node_2", "issue_url"))).toEqual([
      { raw: "{{ node_2.issue_url }}", node: "node_2", key: "issue_url" }
    ])
  })

  test("tells which node a text depends on", () => {
    expect(referencesNode("See {{ node_10.link }}", "node_1")).toBe(false)
    expect(referencesNode("See {{ node_1.link }}", "node_1")).toBe(true)
  })
})

describe("insertReference", () => {
  const reference = "{{ trigger.branch }}"

  test("inserts at the cursor and puts the cursor after it", () => {
    expect(insertReference("On  now", { start: 3, end: 3 }, reference)).toEqual(
      { text: "On {{ trigger.branch }} now", cursor: 23 }
    )
  })

  test("replaces the selection, whichever way it was made", () => {
    expect(
      insertReference("On main now", { start: 7, end: 3 }, reference).text
    ).toBe("On {{ trigger.branch }} now")
  })

  test("keeps a cursor past the end inside the text", () => {
    expect(insertReference("On ", { start: 40, end: 40 }, reference)).toEqual({
      text: "On {{ trigger.branch }}",
      cursor: 23
    })
  })
})
