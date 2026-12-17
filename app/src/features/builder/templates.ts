import { fromWorkflow } from "@/src/features/builder/graph"

export const timerReminder = (name: string, channelId: string) =>
  fromWorkflow({
    name,
    graph: {
      trigger: {
        id: "trigger",
        type: "timer.every_n_minutes",
        params: { minutes: 1 }
      },
      steps: [
        {
          id: "notify",
          type: "discord.post_message",
          params: { channelId, content: "AREA · {{ trigger.time }}" }
        }
      ]
    }
  })

export const githubAlert = (
  name: string,
  repository: string,
  channelId: string
) =>
  fromWorkflow({
    name,
    graph: {
      trigger: {
        id: "trigger",
        type: "github.workflow_run_failed",
        params: { repository }
      },
      steps: [],
      condition: {
        left: "{{ trigger.branch }}",
        operator: "equals",
        right: "main",
        ifTrue: [
          {
            id: "issue",
            type: "github.create_issue",
            params: {
              repository,
              title: "[CI] {{ trigger.branch }} · {{ trigger.commit }}",
              body: "GitHub Actions: {{ trigger.run_url }}"
            }
          },
          {
            id: "notify",
            type: "discord.post_message",
            params: {
              channelId,
              content:
                "GitHub Actions · {{ trigger.branch }}\n{{ trigger.run_url }}\n{{ issue.issue_url }}"
            }
          }
        ],
        ifFalse: []
      }
    }
  })

export const frostAlert = (
  name: string,
  place: { latitude: number | string; longitude: number | string },
  message: string
) =>
  fromWorkflow({
    name,
    graph: {
      trigger: {
        id: "trigger",
        type: "timer.daily",
        params: { time: "07:00" }
      },
      steps: [{ id: "weather", type: "weather.current", params: place }],
      condition: {
        left: "{{ weather.temperature }}",
        operator: "contains",
        right: "-",
        ifTrue: [
          {
            id: "notify",
            type: "inbox.notify",
            params: { message }
          }
        ],
        ifFalse: []
      }
    }
  })

export const eventTask = (name: string, url: string, message: string) =>
  fromWorkflow({
    name,
    graph: {
      trigger: {
        id: "trigger",
        type: "ical.event_starts_soon",
        params: { url, minutes: 30 }
      },
      steps: [
        {
          id: "task",
          type: "inbox.create_task",
          params: { message }
        }
      ]
    }
  })
