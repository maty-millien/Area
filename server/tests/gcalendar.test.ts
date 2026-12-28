import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  spyOn
} from "bun:test"

import { db } from "@server/src/db/client"
import { connections } from "@server/src/db/schema"
import { tick } from "@server/src/runs/scheduler"
import { registry } from "@server/src/services/registry"
import type { Graph } from "@server/src/workflows/schemas"
import {
  connectGoogle,
  expireToken,
  failure,
  googleUser,
  json,
  resetGoogle,
  type Sent,
  startWorkflow,
  workflowRuns
} from "@server/tests/google"
import { Type as t } from "@sinclair/typebox"
import { Value } from "@sinclair/typebox/value"

type FakeEvent = {
  id: string
  summary?: string
  htmlLink: string
  start: { dateTime?: string; date?: string }
  extendedProperties?: { private: Record<string, string> }
  eventType?: string
  attendees?: { self?: boolean; responseStatus: string }[]
}

const api = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
const email = "gcalendar@example.com"

const Created = t.Object({
  summary: t.String(),
  start: t.Object({ dateTime: t.String() }),
  end: t.Object({ dateTime: t.String() }),
  extendedProperties: t.Object({ private: t.Record(t.String(), t.String()) })
})

let session = ""
let userId = ""
let agenda: FakeEvent[] = []
let perPage = 250
let status = 200
let createStatus = 200
let reason = ""
let sent: Sent[] = []

const inMinutes = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000).toISOString()

const event = (id: string, dateTime = inMinutes(5)): FakeEvent => ({
  id,
  summary: `Event ${id}`,
  htmlLink: `https://calendar.google.com/event?eid=${id}`,
  start: { dateTime }
})

const answer = (url: URL, method: string, body: string) => {
  const code = method === "POST" ? createStatus : status
  if (code !== 200)
    return json({ error: { message: "ya29.user", errors: [{ reason }] } }, code)
  if (method === "POST") {
    const { summary, start, extendedProperties } = Value.Parse(
      Created,
      JSON.parse(body)
    )
    const created = {
      ...event(`created-${agenda.length}`, start.dateTime),
      summary,
      extendedProperties
    }
    agenda.push(created)
    return json(created)
  }
  const start = Number(url.searchParams.get("pageToken") ?? 0)
  const end = start + perPage
  return json({
    items: agenda.slice(start, end),
    ...(end < agenda.length ? { nextPageToken: String(end) } : {})
  })
}

const runs = (id: string) => workflowRuns(session, id)

const context = () => ({ userId, signal: new AbortController().signal })

const poll = (minutes = 10) => {
  const type = registry.actions.get("gcalendar.event_starts_soon")
  if (!type) throw new Error("gcalendar.event_starts_soon is missing")
  return type.poll({ minutes }, context())
}

const create = (start: string) => {
  const type = registry.reactions.get("gcalendar.create_event")
  if (!type) throw new Error("gcalendar.create_event is missing")
  return type.run({ title: "Été 🎉", start, durationMinutes: 45 }, context())
}

const createdEvents = () =>
  sent
    .filter(({ url, method }) => url.href === api && method === "POST")
    .map(({ body }) => Value.Parse(Created, JSON.parse(body)))

beforeAll(async () => {
  ;({ session, userId } = await googleUser(email))
})

beforeEach(async () => {
  agenda = []
  perPage = 250
  status = 200
  createStatus = 200
  reason = ""
  sent = []
  await connectGoogle(userId, call => sent.push(call), answer)
})

afterEach(resetGoogle)

describe("gcalendar.event_starts_soon", () => {
  it("publishes the events starting in the window", async () => {
    agenda = [event("a1", "2030-01-01T10:05:00+01:00")]
    const now = spyOn(Date, "now").mockReturnValue(
      Date.parse("2030-01-01T09:00:00Z")
    )
    const found = await poll().finally(() => now.mockRestore())
    expect(found).toEqual([
      {
        id: "a1|2030-01-01T09:05:00.000Z",
        outputs: {
          title: "Event a1",
          start: "2030-01-01T09:05:00.000Z",
          link: "https://calendar.google.com/event?eid=a1"
        }
      }
    ])
    expect(Object.fromEntries(sent[0]?.url.searchParams ?? [])).toEqual({
      timeMin: "2030-01-01T09:00:00.000Z",
      timeMax: "2030-01-01T09:10:00.000Z",
      singleEvents: "true",
      orderBy: "startTime",
      maxResults: "250"
    })
    expect(sent[0]?.token).toBe("Bearer ya29.user")
  })

  it("skips started, later, all-day and AREA events", async () => {
    agenda = [
      event("started", inMinutes(-5)),
      event("later", inMinutes(30)),
      { ...event("day"), start: { date: "2030-01-01" } },
      { ...event("area"), extendedProperties: { private: { area: "created" } } }
    ]
    expect(await poll()).toEqual([])
  })

  it("skips declined events and working locations", async () => {
    agenda = [
      {
        ...event("declined"),
        attendees: [
          { responseStatus: "accepted" },
          { self: true, responseStatus: "declined" }
        ]
      },
      { ...event("office"), eventType: "workingLocation" },
      {
        ...event("accepted"),
        eventType: "default",
        attendees: [
          { responseStatus: "declined" },
          { self: true, responseStatus: "accepted" }
        ]
      }
    ]
    expect((await poll()).map(({ outputs }) => outputs.title)).toEqual([
      "Event accepted"
    ])
  })

  it("passes the cancellation signal to Google", async () => {
    const { signal } = new AbortController()
    await registry.actions
      .get("gcalendar.event_starts_soon")
      ?.poll({ minutes: 10 }, { userId, signal })
    expect(sent.map(call => call.signal)).toEqual([signal])
  })

  it("accepts an event without a title", async () => {
    agenda = [{ ...event("b1"), summary: undefined }]
    expect((await poll())[0]?.outputs.title).toBe("")
  })

  it("follows pages up to a limit", async () => {
    agenda = Array.from({ length: 50 }, (_, index) => event(`c${index}`))
    perPage = 20
    expect(await poll()).toHaveLength(50)
    expect(sent).toHaveLength(3)
    perPage = 10
    expect(await poll()).toHaveLength(40)
  })

  it("names Google Calendar when Google refuses", async () => {
    status = 403
    reason = "insufficientPermissions"
    expect(await failure(poll())).toBe(
      "Google refused access to Google Calendar, reconnect Google and allow Google Calendar"
    )
    reason = "accessNotConfigured"
    expect(await failure(poll())).toContain(
      "Google Calendar API is not enabled"
    )
    reason = "quotaExceeded"
    expect(await failure(poll())).toContain("too many requests")
  })
})

describe("gcalendar.create_event", () => {
  it("creates an event with its duration", async () => {
    expect(await create("2030-01-01T10:00:00+01:00")).toEqual({
      event_id: "created-0",
      link: "https://calendar.google.com/event?eid=created-0"
    })
    expect(createdEvents()).toEqual([
      {
        summary: "Été 🎉",
        start: { dateTime: "2030-01-01T09:00:00.000Z" },
        end: { dateTime: "2030-01-01T09:45:00.000Z" },
        extendedProperties: { private: { area: "created" } }
      }
    ])
  })

  it.each(["2027-07-14", "2027-07-14 10:00:00", '"2027-07-14T10:00:00Z"'])(
    "refuses the start %s",
    async start => {
      expect(await failure(create(start))).toBe(
        `"${start}" needs a date, a time and a time zone`
      )
      expect(sent).toHaveLength(0)
    }
  )

  it("needs a Google connection", async () => {
    await db.delete(connections)
    expect(await failure(create(inMinutes(5)))).toBe("Connect Google first")
    expect(sent).toHaveLength(0)
  })

  it("reports a provider failure once", async () => {
    createStatus = 500
    expect(await failure(create(inMinutes(5)))).toBe(
      "Google Calendar answered 500"
    )
    expect(sent).toHaveLength(1)
  })
})

describe("Google Calendar workflow", () => {
  const graph: Graph = {
    trigger: {
      id: "trigger",
      type: "gcalendar.event_starts_soon",
      params: { minutes: 10 }
    },
    steps: [
      {
        id: "prepare",
        type: "gcalendar.create_event",
        params: {
          title: "Prepare {{ trigger.title }}",
          start: "{{ trigger.start }}",
          durationMinutes: 15
        }
      }
    ]
  }

  const start = () => startWorkflow(session, graph)

  it("runs once per new event and never on its own events", async () => {
    agenda = [event("d1")]
    const id = await start()
    await tick()
    expect(createdEvents()).toHaveLength(0)
    agenda.push(event("d2"))
    await tick()
    await tick()
    expect(createdEvents().map(({ summary }) => summary)).toEqual([
      "Prepare Event d2"
    ])
    expect(await runs(id)).toEqual([{ status: "succeeded", failure: null }])
  })

  it("runs again when an event is moved", async () => {
    await start()
    await tick()
    agenda = [event("e1", inMinutes(5))]
    await tick()
    agenda = [event("e1", inMinutes(8))]
    await tick()
    expect(createdEvents()).toHaveLength(2)
  })

  it("keeps running after the access token expires", async () => {
    const id = await start()
    await tick()
    await expireToken(userId)
    sent = []
    agenda = [event("f1")]
    await tick()
    expect(
      sent
        .filter(({ url }) => url.href.startsWith(api))
        .map(({ token }) => token)
    ).toEqual(["Bearer ya29.new", "Bearer ya29.new"])
    expect(await runs(id)).toEqual([{ status: "succeeded", failure: null }])
  })

  it("records a failed creation without repeating it", async () => {
    const id = await start()
    await tick()
    createStatus = 500
    agenda = [event("g1")]
    await tick()
    await tick()
    expect(await runs(id)).toMatchObject([
      {
        status: "failed",
        failure: { message: "Google Calendar answered 500" }
      }
    ])
  })
})
