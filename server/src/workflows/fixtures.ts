import type { Workflow } from "./schemas"

export const demoWorkflow: Workflow = {
  id: "wf_1",
  name: "Failed CI",
  enabled: true,
  nodes: [
    {
      id: "trigger",
      kind: "action",
      type: "github.workflow_run_failed",
      params: { repository: "maty-millien/Area" },
    },
    {
      id: "on_main",
      kind: "condition",
      left: "{{ trigger.branch }}",
      operator: "equals",
      right: "main",
    },
    {
      id: "issue",
      kind: "reaction",
      type: "github.create_issue",
      params: {
        repository: "maty-millien/Area",
        title: "CI failed on main",
        body: "{{ trigger.run_url }}",
      },
    },
    {
      id: "notify_main",
      kind: "reaction",
      type: "discord.post_message",
      params: {
        channelId: "123",
        content: "CI failed on main: {{ issue.issue_url }}",
      },
    },
    {
      id: "notify_branch",
      kind: "reaction",
      type: "discord.post_message",
      params: {
        channelId: "123",
        content: "CI failed on {{ trigger.branch }}",
      },
    },
  ],
  edges: [
    { from: "trigger", to: "on_main" },
    { from: "on_main", to: "issue", branch: "true" },
    { from: "issue", to: "notify_main" },
    { from: "on_main", to: "notify_branch", branch: "false" },
  ],
  createdAt: "2026-11-30T09:00:00.000Z",
  updatedAt: "2026-11-30T09:00:00.000Z",
}
