import { expect, test } from "bun:test"

import { validateGraph } from "../../../server/src/workflows/validate"
import { checkDraft } from "../../src/builder/check"
import { githubAlert, timerReminder } from "../../src/builder/templates"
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
