import { describe, expect, test } from "bun:test"

import { validateGraph } from "../../../server/src/workflows/validate"
import { checkDraft, fieldsReferencing } from "../../src/builder/check"
import {
  addReaction,
  type Draft,
  emptyDraft,
  moveReaction,
  removeReaction,
  setCondition,
  setName,
  setReactionParam,
  setReactionType,
  setTrigger,
  setTriggerParam
} from "../../src/builder/graph"
import { catalog, demo, registry } from "./fixture"

const trigger = (type: string, params: Record<string, string>): Draft =>
  setName(
    Object.entries(params).reduce(
      (draft, [field, value]) => setTriggerParam(draft, field, value),
      setTrigger(emptyDraft(), type)
    ),
    "Test"
  )

const withFalseBranch = (content: string) => {
  const added = addReaction(
    demo(),
    { list: "ifFalse", index: 0 },
    "discord.post_message"
  )
  if (!added) throw new Error("The demo has a condition")
  return setReactionParam(
    setReactionParam(added.draft, added.id, "channelId", "9"),
    added.id,
    "content",
    content
  )
}

// The places each side flags, as node/field. The client must flag what the
// server flags, no more and no less, so the builder shows a problem before
// the save instead of after it.
const place = (nodeId: string | null, field: string | null) =>
  `${nodeId}/${field ?? ""}`

const sorted = (places: string[]) => [...new Set(places)].toSorted()

const flagged = (draft: Draft) => {
  const { graph, issues } = checkDraft(draft, catalog)
  return {
    client: sorted(
      issues
        .filter(issue => issue.nodeId !== null)
        .map(issue => place(issue.nodeId, issue.field))
    ),
    server: sorted(
      validateGraph(graph, registry).map(error =>
        place(error.nodeId, error.field)
      )
    )
  }
}

const cases: [string, Draft, string[]][] = [
  ["the demo workflow", demo(), []],
  [
    "a step moved above the node it reads",
    moveReaction(demo(), "node_3", -1),
    ["node_3/body"]
  ],
  [
    "a reference to a removed node",
    removeReaction(demo(), "node_2"),
    ["node_3/body"]
  ],
  [
    "a key the node doesn't publish",
    setReactionParam(demo(), "node_1", "content", "{{ trigger.subject }}"),
    ["node_1/content"]
  ],
  [
    "a malformed reference",
    setReactionParam(demo(), "node_1", "content", "{{ trigger }}"),
    ["node_1/content"]
  ],
  [
    "a reference to the other branch",
    withFalseBranch("{{ node_2.issue_url }}"),
    ["node_4/content"]
  ],
  [
    "a reference inside the trigger",
    setTriggerParam(demo(), "repository", "{{ trigger.branch }}"),
    ["trigger/repository"]
  ],
  [
    "a condition without a reference, compared with one",
    setCondition(demo(), { left: "main", right: "{{ trigger.branch }}" }),
    ["condition/left", "condition/right"]
  ],
  [
    "a condition reading a branch node",
    setCondition(demo(), { left: "{{ node_2.issue_url }}" }),
    ["condition/left"]
  ],
  [
    "an unknown REAction, whose keys can't be checked",
    setReactionType(demo(), "node_1", "gone.reaction"),
    ["node_1/"]
  ],
  ["no trigger chosen", setName(emptyDraft(), "Test"), ["trigger/"]],
  [
    "a reference in a number",
    trigger("timer.every_n_minutes", { minutes: "{{ trigger.time }}" }),
    ["trigger/minutes"]
  ],
  [
    "text in a number",
    trigger("timer.every_n_minutes", { minutes: "five" }),
    ["trigger/minutes"]
  ],
  [
    "a number under the minimum",
    trigger("timer.every_n_minutes", { minutes: "0" }),
    ["trigger/minutes"]
  ],
  [
    "a time outside the pattern",
    trigger("timer.daily", { time: "25:00" }),
    ["trigger/time"]
  ],
  [
    "a URL that isn't one",
    trigger("ical.new_event", { url: "planning.ics" }),
    ["trigger/url"]
  ]
]

describe("checkDraft agrees with the server", () => {
  for (const [name, draft, expected] of cases)
    test(name, () => {
      expect(flagged(draft)).toEqual({ client: expected, server: expected })
    })
})

describe("checkDraft", () => {
  test("converts typed text to the schema's types", () => {
    const { graph, issues } = checkDraft(
      trigger("weather.cold_tomorrow", {
        latitude: "48.85",
        longitude: "2.35",
        belowCelsius: "-3"
      }),
      catalog
    )
    expect(issues).toEqual([])
    expect(graph.trigger.params).toEqual({
      latitude: 48.85,
      longitude: 2.35,
      belowCelsius: -3
    })
  })

  test("leaves out values of parameters the type doesn't have", () => {
    const draft = setTriggerParam(demo(), "removedParameter", "x")
    expect(checkDraft(draft, catalog).graph.trigger.params).toEqual({
      repository: "maty-millien/Area"
    })
  })

  test("asks for a name and every required field", () => {
    const { issues } = checkDraft(
      setTrigger(emptyDraft(), "timer.daily"),
      catalog
    )
    expect(issues).toEqual([
      { nodeId: null, field: "name", code: "required", values: {} },
      { nodeId: "trigger", field: "time", code: "required", values: {} }
    ])
  })

  test("says what a wrong reference should have been", () => {
    const { issues } = checkDraft(
      setReactionParam(demo(), "node_1", "content", "{{ trigger.subject }}"),
      catalog
    )
    expect(issues).toEqual([
      {
        nodeId: "node_1",
        field: "content",
        code: "unknownKey",
        values: {
          reference: "{{ trigger.subject }}",
          node: "trigger",
          keys: "branch, commit, author_email, run_url"
        }
      }
    ])
  })
})

describe("fieldsReferencing", () => {
  test("lists what removing a node would break", () => {
    expect(fieldsReferencing(demo(), "node_1")).toEqual([
      { nodeId: "node_2", field: "body" }
    ])
    expect(fieldsReferencing(demo(), "trigger")).toEqual([
      { nodeId: "node_1", field: "content" },
      { nodeId: "node_2", field: "body" },
      { nodeId: "node_3", field: "to" },
      { nodeId: "condition", field: "left" }
    ])
    expect(fieldsReferencing(demo(), "node_3")).toEqual([])
  })
})
