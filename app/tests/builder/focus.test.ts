import { expect, test } from "bun:test"

import { focusKeys, nodeOfKey } from "../../src/components/builder/context"

test("a focus key inside a step names the card to open", () => {
  expect(nodeOfKey(focusKeys.type("trigger"))).toBe("trigger")
  expect(nodeOfKey(focusKeys.field("node_2", "content"))).toBe("node_2")
  expect(nodeOfKey(focusKeys.move("node_3", -1))).toBe("node_3")
  expect(nodeOfKey(focusKeys.remove("node_1"))).toBe("node_1")
})

test("keys outside the cards open nothing", () => {
  expect(nodeOfKey(focusKeys.name)).toBeNull()
  expect(nodeOfKey(focusKeys.summary)).toBeNull()
  expect(nodeOfKey(focusKeys.add("ifTrue"))).toBeNull()
  expect(nodeOfKey(focusKeys.addCondition)).toBeNull()
  expect(nodeOfKey(focusKeys.removeCondition)).toBeNull()
  expect(nodeOfKey(focusKeys.field("condition", "left"))).toBeNull()
})
