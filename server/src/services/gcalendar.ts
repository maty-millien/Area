import {
  action,
  notImplemented,
  reaction,
  type Service
} from "@server/src/services/define"
import { Type as t } from "@sinclair/typebox"

export const gcalendar: Service = {
  id: "gcalendar",
  name: "Google Calendar",
  auth: "oauth2",
  provider: "google",
  actions: [
    action({
      id: "gcalendar.event_starts_soon",
      name: "Event starts within N minutes",
      description:
        "Triggers when an event of the primary calendar starts within N minutes.",
      parameters: t.Object({ minutes: t.Integer({ minimum: 1 }) }),
      publishes: ["title", "start", "link"],
      poll: notImplemented("gcalendar.event_starts_soon")
    })
  ],
  reactions: [
    reaction({
      id: "gcalendar.create_event",
      name: "Create an event",
      description: "Creates an event in the primary calendar.",
      parameters: t.Object({
        title: t.String(),
        start: t.String({ format: "date-time" }),
        durationMinutes: t.Integer({ minimum: 1 })
      }),
      publishes: ["event_id", "link"],
      run: notImplemented("gcalendar.create_event")
    })
  ]
}
