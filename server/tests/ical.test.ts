import { afterEach, describe, expect, it, mock, setSystemTime } from "bun:test"

import { createIcal } from "@server/src/services/ical"
import { listEvents, listOccurrences } from "@server/src/services/ical-parser"

const calendar = (...lines: string[]) =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", ...lines, "END:VCALENDAR"].join("\r\n")

const vevent = (...lines: string[]) => ["BEGIN:VEVENT", ...lines, "END:VEVENT"]

const at = (iso: string) => new Date(iso).getTime()

const starts = (source: string, from: string, to: string) =>
  listOccurrences(source, at(from), at(to)).map(({ uid, start }) => [
    uid,
    start
  ])

const find = <Type extends { id: string }>(list: Type[], id: string) => {
  const found = list.find(item => item.id === id)
  if (!found) throw new Error(`${id} missing`)
  return found
}

const service = (source: string) => {
  const fetchFeed = mock(() => Promise.resolve(source))
  const ical = createIcal(fetchFeed)
  return {
    fetchFeed,
    soon: find(ical.actions, "ical.event_starts_soon"),
    added: find(ical.actions, "ical.new_event")
  }
}

const context = { userId: "test", signal: new AbortController().signal }

afterEach(() => {
  setSystemTime()
})

describe("ical parser", () => {
  it("converts named time zones, UTC and floating times", () => {
    const source = calendar(
      ...vevent(
        "UID:paris",
        "SUMMARY:Paris",
        "DTSTART;TZID=Europe/Paris:20261216T100000"
      ),
      ...vevent("UID:utc", "DTSTART:20261216T100000Z"),
      ...vevent("UID:floating", "DTSTART:20261216T100000")
    )
    expect(listEvents(source).map(({ uid, start }) => [uid, start])).toEqual([
      ["paris", "2026-12-16T09:00:00.000Z"],
      ["utc", "2026-12-16T10:00:00.000Z"],
      ["floating", "2026-12-16T10:00:00.000Z"]
    ])
  })

  it("uses the calendar default zone for floating and date-only events", () => {
    const source = calendar(
      "X-WR-TIMEZONE:America/New_York",
      ...vevent("UID:floating", "DTSTART:20260701T090000"),
      ...vevent("UID:day", "DTSTART;VALUE=DATE:20260702")
    )
    expect(
      listEvents(source).map(event => [event.uid, event.start, event.at])
    ).toEqual([
      ["floating", "2026-07-01T13:00:00.000Z", at("2026-07-01T13:00:00Z")],
      ["day", "2026-07-02", at("2026-07-02T04:00:00Z")]
    ])
  })

  it("reads custom VTIMEZONE definitions", () => {
    const source = calendar(
      "BEGIN:VTIMEZONE",
      "TZID:Custom Zone",
      "BEGIN:STANDARD",
      "DTSTART:19700101T000000",
      "TZOFFSETFROM:+0530",
      "TZOFFSETTO:+0530",
      "END:STANDARD",
      "END:VTIMEZONE",
      ...vevent("UID:custom", "DTSTART;TZID=Custom Zone:20261216T100000")
    )
    expect(listEvents(source)[0]?.start).toBe("2026-12-16T04:30:00.000Z")
  })

  it("handles daylight saving changes", () => {
    const source = calendar(
      ...vevent(
        "UID:weekly",
        "DTSTART;TZID=Europe/Paris:20260320T090000",
        "RRULE:FREQ=WEEKLY;COUNT=3"
      )
    )
    expect(
      starts(source, "2026-03-01T00:00:00Z", "2026-04-30T00:00:00Z")
    ).toEqual([
      ["weekly", "2026-03-20T08:00:00.000Z"],
      ["weekly", "2026-03-27T08:00:00.000Z"],
      ["weekly", "2026-04-03T07:00:00.000Z"]
    ])
  })

  it("expands recurrences with exclusions and overrides", () => {
    const source = calendar(
      ...vevent(
        "UID:daily",
        "SUMMARY:Standup",
        "DTSTART;TZID=Europe/Paris:20261214T100000",
        "RRULE:FREQ=DAILY",
        "EXDATE;TZID=Europe/Paris:20261215T100000"
      ),
      ...vevent(
        "UID:daily",
        "SUMMARY:Moved standup",
        "RECURRENCE-ID;TZID=Europe/Paris:20261216T100000",
        "DTSTART;TZID=Europe/Paris:20261216T150000"
      ),
      ...vevent(
        "UID:daily",
        "RECURRENCE-ID;TZID=Europe/Paris:20261217T100000",
        "DTSTART;TZID=Europe/Paris:20261217T100000",
        "STATUS:CANCELLED"
      )
    )
    const found = listOccurrences(
      source,
      at("2026-12-14T00:00:00Z"),
      at("2026-12-18T23:00:00Z")
    )
    expect(found.map(({ title, start }) => [title, start])).toEqual([
      ["Standup", "2026-12-14T09:00:00.000Z"],
      ["Moved standup", "2026-12-16T14:00:00.000Z"],
      ["Standup", "2026-12-18T09:00:00.000Z"]
    ])
  })

  it("stops expanding long recurrences", () => {
    const source = calendar(
      ...vevent(
        "UID:minutely",
        "DTSTART:20000101T000000Z",
        "RRULE:FREQ=MINUTELY"
      )
    )
    expect(
      starts(source, "2026-12-16T00:00:00Z", "2026-12-16T01:00:00Z")
    ).toEqual([])
  })

  it("skips cancelled events and overrides in the event list", () => {
    const source = calendar(
      ...vevent("UID:gone", "DTSTART:20261216T100000Z", "STATUS:CANCELLED"),
      ...vevent("UID:series", "DTSTART:20261216T100000Z", "RRULE:FREQ=DAILY"),
      ...vevent(
        "UID:series",
        "RECURRENCE-ID:20261217T100000Z",
        "DTSTART:20261217T120000Z"
      )
    )
    expect(listEvents(source).map(({ uid }) => uid)).toEqual(["series"])
  })

  it("rejects invalid feeds", () => {
    expect(() => listEvents("not a calendar")).toThrow(
      "The calendar feed is not valid iCalendar"
    )
    expect(() => listEvents("BEGIN:VCARD\r\nEND:VCARD")).toThrow(
      "The calendar feed is not valid iCalendar"
    )
  })
})

describe("ical actions", () => {
  const source = calendar(
    ...vevent(
      "UID:review",
      "SUMMARY:Review",
      "LOCATION:Room 4",
      "DTSTART;TZID=Europe/Paris:20261216T101000"
    ),
    ...vevent("UID:later", "SUMMARY:Later", "DTSTART:20261216T120000Z")
  )

  it("triggers on events starting within the window", async () => {
    setSystemTime(new Date("2026-12-16T09:00:00Z"))
    const { soon, fetchFeed } = service(source)
    expect(
      await soon.poll(
        { url: "https://example.com/feed.ics", minutes: 15 },
        context
      )
    ).toEqual([
      {
        id: "review|2026-12-16T09:10:00.000Z",
        outputs: {
          title: "Review",
          start: "2026-12-16T09:10:00.000Z",
          location: "Room 4"
        }
      }
    ])
    expect(fetchFeed).toHaveBeenCalledWith(
      "https://example.com/feed.ics",
      context.signal
    )
  })

  it("ignores events outside the window", async () => {
    setSystemTime(new Date("2026-12-16T09:11:00Z"))
    const { soon } = service(source)
    expect(
      await soon.poll(
        { url: "https://example.com/feed.ics", minutes: 30 },
        context
      )
    ).toEqual([])
  })

  it("lists every event keyed by uid and start", async () => {
    const { added } = service(source)
    expect(
      await added.poll({ url: "https://example.com/feed.ics" }, context)
    ).toEqual([
      {
        id: "review|2026-12-16T09:10:00.000Z",
        outputs: {
          title: "Review",
          start: "2026-12-16T09:10:00.000Z",
          location: "Room 4"
        }
      },
      {
        id: "later|2026-12-16T12:00:00.000Z",
        outputs: {
          title: "Later",
          start: "2026-12-16T12:00:00.000Z",
          location: ""
        }
      }
    ])
  })

  it("reports fetch failures", async () => {
    const ical = createIcal(() =>
      Promise.reject(new Error("Calendar is too large"))
    )
    const added = find(ical.actions, "ical.new_event")
    const message = await added
      .poll({ url: "https://example.com/feed.ics" }, context)
      .then(
        () => "",
        (error: unknown) => (error instanceof Error ? error.message : "")
      )
    expect(message).toBe("Calendar is too large")
  })
})
