import { describeService } from "../../../server/src/services/define"
import { registry } from "../../../server/src/services/registry"
import type { About } from "../../src/api/types"
import { toCatalog } from "../../src/features/builder/catalog"
import { type Draft, fromWorkflow } from "../../src/features/builder/graph"

export const about: About = {
  schemaVersion: 1,
  client: { host: "" },
  server: { current_time: 0, services: registry.services.map(describeService) }
}

export const catalog = toCatalog(about)

export { registry }

export const demo = (): Draft =>
  fromWorkflow({
    name: "Failed run",
    graph: {
      trigger: {
        id: "trigger",
        type: "github.workflow_run_failed",
        params: { repository: "maty-millien/Area" }
      },
      steps: [
        {
          id: "node_1",
          type: "discord.post_message",
          params: {
            channelId: "123",
            content: "Run failed on {{ trigger.branch }}: {{ trigger.run_url }}"
          }
        }
      ],
      condition: {
        left: "{{ trigger.branch }}",
        operator: "equals",
        right: "main",
        ifTrue: [
          {
            id: "node_2",
            type: "github.create_issue",
            params: {
              repository: "maty-millien/Area",
              title: "CI failed",
              body: "{{ trigger.run_url }} posted as {{ node_1.message_id }}"
            }
          },
          {
            id: "node_3",
            type: "gmail.send_mail",
            params: {
              to: "{{ trigger.author_email }}",
              subject: "Your commit broke CI",
              body: "{{ node_2.issue_url }}"
            }
          }
        ],
        ifFalse: []
      }
    }
  })
