import { Type as t } from "@sinclair/typebox"
import { action, notImplemented, type Service } from "./define"

export const ical: Service = {
  id: "ical",
  name: "iCal feed",
  auth: "none",
  actions: [
    action({
      id: "ical.event_starts_soon",
      name: "Event starts within N minutes",
      description:
        "Triggers when an event of an .ics feed starts within N minutes.",
      parameters: t.Object({
        url: t.String({ format: "uri" }),
        minutes: t.Integer({ minimum: 1 }),
      }),
      publishes: ["title", "start", "location"],
      poll: notImplemented("ical.event_starts_soon"),
    }),
    action({
      id: "ical.new_event",
      name: "New event added",
      description: "Triggers when an event appears in an .ics feed.",
      parameters: t.Object({ url: t.String({ format: "uri" }) }),
      publishes: ["title", "start", "location"],
      poll: notImplemented("ical.new_event"),
    }),
  ],
  reactions: [],
}
