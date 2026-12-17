import { expect, test } from "bun:test"

import { validateGraph } from "../../../server/src/workflows/validate"
import { checkDraft } from "../../src/features/builder/check"
import {
  eventTask,
  frostAlert,
  githubAlert,
  timerReminder
} from "../../src/features/builder/templates"
import { catalog, registry } from "./fixture"

const channel = "1234567890123456789"

test("Discord templates survive builder conversion and server validation without rounding IDs", () => {
  const timer = checkDraft(timerReminder("Timer", channel), catalog)
  const github = checkDraft(
    githubAlert("Failures", "team/app", channel),
    catalog
  )
  for (const draft of [timer, github]) {
    expect(draft.issues).toEqual([])
    expect(validateGraph(draft.graph, registry)).toEqual([])
  }
  expect(timer.graph.steps[0]?.params.channelId).toBe(channel)
  expect(github.graph.condition?.ifTrue[0]?.params.repository).toBe("team/app")
  expect(github.graph.condition?.ifTrue[1]?.params.channelId).toBe(channel)
  expect(github.graph.condition?.ifTrue[1]?.params.content).toContain(
    "{{ issue.issue_url }}"
  )
  expect(github.graph.condition?.ifFalse).toEqual([])
})

test("a repository URL or a channel name cannot be saved as a destination", () => {
  const { issues } = checkDraft(
    githubAlert("Failures", "https://github.com/team/app", "#general"),
    catalog
  )
  expect(issues.map(issue => issue.field)).toContain("repository")
  expect(issues.map(issue => issue.field)).toContain("channelId")
})

test("the templates without an account pass the builder and the server checks", () => {
  const frost = checkDraft(
    frostAlert(
      "Frost",
      { latitude: 48.85, longitude: 2.35 },
      "Frost: {{ weather.temperature }} °C"
    ),
    catalog
  )
  const task = checkDraft(
    eventTask(
      "Prepare",
      "https://example.com/planning.ics",
      "Prepare {{ trigger.title }}"
    ),
    catalog
  )
  for (const draft of [frost, task]) {
    expect(draft.issues).toEqual([])
    expect(validateGraph(draft.graph, registry)).toEqual([])
  }
  expect(frost.graph.steps[0]?.params).toEqual({
    latitude: 48.85,
    longitude: 2.35
  })
  expect(task.graph.trigger.params.minutes).toBe(30)
})

test("a feed address that isn't a URL is reported before saving", () => {
  const { issues } = checkDraft(eventTask("Prepare", "planning", "Go"), catalog)
  expect(issues.map(issue => issue.field)).toEqual(["url"])
})
