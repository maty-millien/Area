import { treaty } from "@elysiajs/eden"

import { app } from "../src/app"

export const { api } = treaty(app)

export const ok = <T>({ data }: { data: T | null }) => {
  if (data === null) throw new Error("The request failed")
  return data
}

export const request = (method: string, path: string, body?: unknown) =>
  app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    })
  )

export const workflowInput = (minutes = 5) => ({
  name: "Test",
  graph: {
    trigger: {
      id: "trigger" as const,
      type: "timer.every_n_minutes",
      params: { minutes }
    },
    steps: [
      {
        id: "notify",
        type: "discord.post_message",
        params: { channelId: "123", content: "It is {{ trigger.time }}" }
      }
    ]
  }
})
