import ICAL from "ical.js"

export type CalendarEvent = {
  uid: string
  title: string
  location: string
  start: string
  at: number
}

type Entry = {
  uid: string
  title: string
  location: string
  tzid: string | undefined
  event: ICAL.Event
  cancelled: boolean
  recurrence: ICAL.Time | undefined
  recurrenceTzid: string | undefined
}

const maxOccurrences = 10_000
const maxEvents = 10_000

const formatters = new Map<string, Intl.DateTimeFormat>()

const formatter = (zone: string) => {
  const cached = formatters.get(zone)
  if (cached) return cached
  const created = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23"
  })
  if (formatters.size < 256) formatters.set(zone, created)
  return created
}

const isZone = (zone: string | undefined): zone is string => {
  if (!zone) return false
  try {
    formatter(zone)
    return true
  } catch {
    return false
  }
}

const offsetAt = (zone: string, instant: number) => {
  const parts: Record<string, number> = {}
  for (const { type, value } of formatter(zone).formatToParts(instant))
    parts[type] = Number(value)
  const wall = Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0
  )
  return wall - Math.floor(instant / 1000) * 1000
}

const fromWall = (wall: number, zone: string) => {
  const guess = wall - offsetAt(zone, wall)
  return wall - offsetAt(zone, guess)
}

const wallOf = (time: ICAL.Time) =>
  Date.UTC(
    time.year,
    time.month - 1,
    time.day,
    time.isDate ? 0 : time.hour,
    time.isDate ? 0 : time.minute,
    time.isDate ? 0 : time.second
  )

const utcNames = new Set(["UTC", "Z", "GMT", "ETC/UTC", "ETC/GMT"])

const text = (component: ICAL.Component, name: string) => {
  const value = component.getFirstPropertyValue(name)
  return typeof value === "string" ? value : ""
}

const zoneParameter = (property: ICAL.Property | null) => {
  const value = property?.getParameter("tzid")
  return typeof value === "string" ? value : undefined
}

const readRoots = (source: string) => {
  let parsed: unknown
  try {
    parsed = ICAL.parse(source)
  } catch {
    throw new Error("The calendar feed is not valid iCalendar")
  }
  const list: unknown[] =
    Array.isArray(parsed) && Array.isArray(parsed[0]) ? parsed : [parsed]
  const roots = list
    .filter(item => Array.isArray(item))
    .map(item => new ICAL.Component(item))
  if (!roots.some(root => root.name === "vcalendar"))
    throw new Error("The calendar feed is not valid iCalendar")
  return roots.filter(root => root.name === "vcalendar")
}

const readCalendar = (source: string) => {
  const roots = readRoots(source)
  const zones = new Map<string, ICAL.Timezone>()
  const entries: Entry[] = []
  let fallback = "UTC"
  for (const root of roots) {
    const declared = text(root, "x-wr-timezone")
    if (isZone(declared)) fallback = declared
    for (const component of root.getAllSubcomponents("vtimezone")) {
      const tzid = text(component, "tzid")
      if (tzid) zones.set(tzid, new ICAL.Timezone(component))
    }
    for (const component of root.getAllSubcomponents("vevent")) {
      if (entries.length >= maxEvents)
        throw new Error("Too many calendar events")
      const dtstart = component.getFirstProperty("dtstart")
      if (!dtstart) continue
      const recurrence = component.getFirstProperty("recurrence-id")
      const title = text(component, "summary")
      const recurrenceValue = recurrence?.getFirstValue()
      entries.push({
        uid: text(component, "uid") || title,
        title,
        location: text(component, "location"),
        tzid: zoneParameter(dtstart),
        event: new ICAL.Event(component, { exceptions: [] }),
        cancelled: text(component, "status").toUpperCase() === "CANCELLED",
        recurrence:
          recurrenceValue instanceof ICAL.Time ? recurrenceValue : undefined,
        recurrenceTzid: zoneParameter(recurrence)
      })
    }
  }
  const resolve = (time: ICAL.Time, tzid: string | undefined) => {
    const wall = wallOf(time)
    if (time.isDate) return fromWall(wall, fallback)
    if (time.zone?.tzid === "UTC") return wall
    if (!tzid) return fromWall(wall, fallback)
    if (utcNames.has(tzid.toUpperCase())) return wall
    if (isZone(tzid)) return fromWall(wall, tzid)
    const zone = zones.get(tzid)
    if (zone) return wall - zone.utcOffset(time) * 1000
    return fromWall(wall, fallback)
  }
  return { entries, resolve }
}

const toEvent = (entry: Entry, time: ICAL.Time, at: number): CalendarEvent => ({
  uid: entry.uid,
  title: entry.title,
  location: entry.location,
  start: time.isDate ? time.toString() : new Date(at).toISOString(),
  at
})

export const listEvents = (source: string) => {
  const { entries, resolve } = readCalendar(source)
  return entries
    .filter(entry => !entry.cancelled && !entry.recurrence)
    .map(entry => {
      const start = entry.event.startDate
      return toEvent(entry, start, resolve(start, entry.tzid))
    })
    .toSorted((first, second) => first.at - second.at)
}

export const listOccurrences = (source: string, from: number, to: number) => {
  const { entries, resolve } = readCalendar(source)
  const found: CalendarEvent[] = []
  const overridden = new Set<string>()
  let remaining = 20_000
  const inRange = (at: number) => at >= from && at <= to
  for (const entry of entries) {
    if (!entry.recurrence) continue
    overridden.add(
      `${entry.uid}|${resolve(entry.recurrence, entry.recurrenceTzid ?? entry.tzid)}`
    )
    if (entry.cancelled) continue
    const start = entry.event.startDate
    const at = resolve(start, entry.tzid)
    if (inRange(at)) found.push(toEvent(entry, start, at))
  }
  for (const entry of entries) {
    if (entry.recurrence || entry.cancelled) continue
    if (!entry.event.isRecurring()) {
      const start = entry.event.startDate
      const at = resolve(start, entry.tzid)
      if (inRange(at)) found.push(toEvent(entry, start, at))
      continue
    }
    const iterator = entry.event.iterator()
    for (let count = 0; count < maxOccurrences; count += 1) {
      if (remaining-- <= 0) throw new Error("Too many calendar occurrences")
      const next = iterator.next()
      if (!next) break
      const at = resolve(next, entry.tzid)
      if (at > to) break
      if (inRange(at) && !overridden.has(`${entry.uid}|${at}`))
        found.push(toEvent(entry, next, at))
    }
  }
  return found.toSorted((first, second) => first.at - second.at)
}
