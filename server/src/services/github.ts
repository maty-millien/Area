import { Type as t } from "@sinclair/typebox"

import { action, notImplemented, reaction, type Service } from "./define"

export const github: Service = {
  id: "github",
  name: "GitHub",
  auth: "oauth2",
  provider: "github",
  actions: [
    action({
      id: "github.workflow_run_failed",
      name: "Workflow run failed",
      description: "Triggers when a GitHub Actions run fails in a repository.",
      parameters: t.Object({ repository: t.String() }),
      publishes: ["branch", "commit", "author_email", "run_url"],
      poll: notImplemented("github.workflow_run_failed")
    })
  ],
  reactions: [
    reaction({
      id: "github.create_issue",
      name: "Create an issue",
      description: "Opens an issue in a repository.",
      parameters: t.Object({
        repository: t.String(),
        title: t.String(),
        body: t.String()
      }),
      publishes: ["issue_url"],
      run: notImplemented("github.create_issue")
    })
  ]
}
