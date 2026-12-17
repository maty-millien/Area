import { describe, expect, test } from "bun:test"

import { catalogLabels } from "../../src/features/builder/catalog"
import { setReactionType } from "../../src/features/builder/graph"
import { pickerGroups, typeGroups } from "../../src/features/builder/picker"
import { scopeOf } from "../../src/features/builder/scope"
import { catalog, demo } from "./fixture"

const labels = catalogLabels(() => {})
const title = (entry: { nodeId: string }) => entry.nodeId

describe("pickerGroups", () => {
  test("offers each earlier key as a reference, grouped by step", () => {
    const scope = scopeOf(demo(), catalog, { kind: "node", id: "node_2" }) ?? []
    const groups = pickerGroups(scope, catalog, labels, title)
    expect(groups.map(group => group.label)).toEqual(["trigger", "node_1"])
    expect(groups[1]?.options).toEqual([
      { value: "{{ node_1.message_id }}", label: "Message id" }
    ])
    expect(groups.map(group => group.icon)).toEqual(["github", "discord"])
    expect(groups[0]?.options.map(option => option.value)).toEqual([
      "{{ trigger.branch }}",
      "{{ trigger.commit }}",
      "{{ trigger.author_email }}",
      "{{ trigger.run_url }}"
    ])
  })

  test("leaves out a step whose type is unknown", () => {
    const draft = setReactionType(demo(), "node_1", "gone.reaction")
    const scope = scopeOf(draft, catalog, { kind: "node", id: "node_2" }) ?? []
    expect(
      pickerGroups(scope, catalog, labels, title).map(group => group.label)
    ).toEqual(["trigger"])
  })
})

describe("typeGroups", () => {
  test("groups the REActions by service and skips services without any", () => {
    const groups = typeGroups(catalog, "reaction", labels)
    expect(groups.map(group => group.label)).toEqual(
      catalog.services
        .filter(service => service.reactions.length > 0)
        .map(service => service.name)
    )
    expect(groups.flatMap(group => group.options).length).toBe(
      catalog.reactions.size
    )
  })

  test("lists every Action", () => {
    expect(
      typeGroups(catalog, "action", labels).flatMap(group => group.options)
        .length
    ).toBe(catalog.actions.size)
  })
})
