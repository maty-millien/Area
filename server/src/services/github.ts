import {
  action,
  type NodeContext,
  reaction,
  type Service
} from "@server/src/services/define"
import { connectedTokens, requestJson } from "@server/src/services/http"
import { Type as t } from "@sinclair/typebox"

const repositoryPattern = "^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$"
const Repository = t.String({ pattern: repositoryPattern })

const WorkflowRuns = t.Object({
  workflow_runs: t.Array(
    t.Object({
      id: t.Number(),
      head_branch: t.Union([t.String(), t.Null()]),
      head_sha: t.String(),
      html_url: t.String(),
      head_commit: t.Optional(
        t.Union([
          t.Object({
            author: t.Optional(
              t.Union([t.Object({ email: t.Optional(t.String()) }), t.Null()])
            )
          }),
          t.Null()
        ])
      )
    })
  )
})

const Issue = t.Object({ html_url: t.String() })

const repositoryUrl = (repository: string) => {
  if (!new RegExp(repositoryPattern).test(repository))
    throw new Error(`"${repository}" is not a repository like owner/name`)
  const [owner = "", name = ""] = repository.split("/")
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`
}

const describe = (repository: string) => (status: number) =>
  status === 401
    ? "GitHub refused the connection, reconnect GitHub"
    : status === 403 || status === 404
      ? `Your GitHub account can't access ${repository}`
      : `GitHub answered ${status}`

const githubRequest = async (
  { userId, signal }: NodeContext,
  repository: string,
  path: string,
  init: RequestInit = {}
) => {
  const tokens = await connectedTokens(userId, "github")
  return {
    url: `${repositoryUrl(repository)}${path}`,
    init: {
      ...init,
      signal,
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${tokens.accessToken}`,
        "user-agent": "AREA",
        "x-github-api-version": "2022-11-28",
        ...(init.body ? { "content-type": "application/json" } : {})
      },
      describe: describe(repository)
    }
  }
}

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
      parameters: t.Object({ repository: Repository }),
      publishes: ["branch", "commit", "author_email", "run_url"],
      poll: async ({ repository }, context) => {
        const { url, init } = await githubRequest(
          context,
          repository,
          "/actions/runs?status=failure&per_page=30"
        )
        const { workflow_runs } = await requestJson(WorkflowRuns, url, init)
        return workflow_runs.map(run => ({
          id: String(run.id),
          outputs: {
            branch: run.head_branch ?? "",
            commit: run.head_sha,
            author_email: run.head_commit?.author?.email ?? "",
            run_url: run.html_url
          }
        }))
      }
    })
  ],
  reactions: [
    reaction({
      id: "github.create_issue",
      name: "Create an issue",
      description: "Opens an issue in a repository.",
      parameters: t.Object({
        repository: Repository,
        title: t.String({ minLength: 1, maxLength: 256 }),
        body: t.String()
      }),
      publishes: ["issue_url"],
      run: async ({ repository, title, body }, context) => {
        const { url, init } = await githubRequest(
          context,
          repository,
          "/issues",
          {
            method: "POST",
            body: JSON.stringify({ title: title.slice(0, 256), body })
          }
        )
        const issue = await requestJson(Issue, url, init)
        return { issue_url: issue.html_url }
      }
    })
  ]
}
