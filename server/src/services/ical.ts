import { fetchCalendar } from "@server/src/services/calendar-feed"
import { action, type Service } from "@server/src/services/define"
import {
  type CalendarEvent,
  listEvents,
  listOccurrences
} from "@server/src/services/ical-parser"
import { Type as t } from "@sinclair/typebox"

const toTrigger = ({ uid, title, location, start }: CalendarEvent) => ({
  id: `${uid}|${start}`,
  outputs: { title, start, location }
})

export const createIcal = (fetchFeed = fetchCalendar): Service => ({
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
        minutes: t.Integer({ minimum: 1 })
      }),
      publishes: ["title", "start", "location"],
      poll: async ({ url, minutes }, { signal }) => {
        const source = await fetchFeed(url, signal)
        const now = Date.now()
        return listOccurrences(source, now, now + minutes * 60_000).map(
          toTrigger
        )
      }
    }),
    action({
      id: "ical.new_event",
      name: "New event added",
      description: "Triggers when an event appears in an .ics feed.",
      parameters: t.Object({ url: t.String({ format: "uri" }) }),
      publishes: ["title", "start", "location"],
      poll: async ({ url }, { signal }) =>
        listEvents(await fetchFeed(url, signal)).map(toTrigger)
    })
  ],
  reactions: []
})

export const ical = createIcal()
