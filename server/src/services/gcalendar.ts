import { action, reaction, type Service } from "@server/src/services/define"
import { type GoogleInit, googleInit } from "@server/src/services/google"
import { requestJson } from "@server/src/services/http"
import { type Static, Type as t } from "@sinclair/typebox"

const api = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
const pageSize = 250
const maxPages = 4
const zonedDateTime = /T.*(?:Z|[+-]\d{2}:\d{2})$/
const createdByArea = { private: { area: "created" } }

const CalendarEvent = t.Object({
  id: t.String(),
  summary: t.Optional(t.String()),
  htmlLink: t.String(),
  start: t.Object({ dateTime: t.Optional(t.String()) }),
  eventType: t.Optional(t.String()),
  attendees: t.Optional(
    t.Array(
      t.Object({
        self: t.Optional(t.Boolean()),
        responseStatus: t.Optional(t.String())
      })
    )
  ),
  extendedProperties: t.Optional(
    t.Object({ private: t.Optional(t.Record(t.String(), t.String())) })
  )
})

const EventList = t.Object({
  items: t.Array(CalendarEvent),
  nextPageToken: t.Optional(t.String())
})

const CreatedEvent = t.Object({ id: t.String(), htmlLink: t.String() })

const listEvents = async (
  from: number,
  to: number,
  init: GoogleInit,
  pageToken?: string,
  page = 1
): Promise<Static<typeof CalendarEvent>[]> => {
  const search = new URLSearchParams({
    timeMin: new Date(from).toISOString(),
    timeMax: new Date(to).toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(pageSize)
  })
  if (pageToken) search.set("pageToken", pageToken)
  const { items, nextPageToken } = await requestJson(
    EventList,
    `${api}?${search}`,
    init
  )
  return nextPageToken && page < maxPages
    ? [...items, ...(await listEvents(from, to, init, nextPageToken, page + 1))]
    : items
}

const isIgnored = ({
  eventType,
  attendees,
  extendedProperties
}: Static<typeof CalendarEvent>) =>
  eventType === "workingLocation" ||
  extendedProperties?.private?.area !== undefined ||
  attendees?.some(
    ({ self, responseStatus }) => self && responseStatus === "declined"
  )

const toTrigger = (
  event: Static<typeof CalendarEvent>,
  from: number,
  to: number
) => {
  const { dateTime } = event.start
  if (!dateTime || isIgnored(event)) return []
  const at = Date.parse(dateTime)
  if (!(at >= from && at <= to)) return []
  const start = new Date(at).toISOString()
  return [
    {
      id: `${event.id}|${start}`,
      outputs: { title: event.summary ?? "", start, link: event.htmlLink }
    }
  ]
}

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
        "Triggers when an event of the primary calendar starts within N minutes. Ignores all-day events, events you declined and events created by AREA.",
      parameters: t.Object({ minutes: t.Integer({ minimum: 1 }) }),
      publishes: ["title", "start", "link"],
      poll: async ({ minutes }, context) => {
        const init = await googleInit("Google Calendar", context)
        const from = Date.now()
        const to = from + minutes * 60_000
        const found = await listEvents(from, to, init)
        return found.flatMap(event => toTrigger(event, from, to))
      }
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
      run: async ({ title, start, durationMinutes }, context) => {
        const from = Date.parse(start)
        if (!zonedDateTime.test(start) || Number.isNaN(from))
          throw new Error(`"${start}" needs a date, a time and a time zone`)
        const init = await googleInit("Google Calendar", context, {
          method: "POST",
          body: JSON.stringify({
            summary: title,
            start: { dateTime: new Date(from).toISOString() },
            end: {
              dateTime: new Date(from + durationMinutes * 60_000).toISOString()
            },
            extendedProperties: createdByArea
          })
        })
        const { id, htmlLink } = await requestJson(CreatedEvent, api, init)
        return { event_id: id, link: htmlLink }
      }
    })
  ]
}
