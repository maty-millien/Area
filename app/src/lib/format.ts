export const formatDateTime = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "medium"
  }).format(new Date(iso))

const relativeSteps: [Intl.RelativeTimeFormatUnit, number][] = [
  ["second", 60],
  ["minute", 60],
  ["hour", 24],
  ["day", 7],
  ["week", 4.35],
  ["month", 12],
  ["year", Infinity]
]

export const formatRelative = (
  iso: string,
  locale: string,
  now = Date.now()
) => {
  let value = (new Date(iso).getTime() - now) / 1000
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  if (Math.abs(value) < 45) return format.format(0, "second")
  for (const [unit, size] of relativeSteps) {
    if (Math.abs(value) < size) return format.format(Math.round(value), unit)
    value /= size
  }
  return format.format(Math.round(value), "year")
}

export const formatTime = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(new Date(iso))

export const formatDuration = (
  startIso: string,
  endIso: string,
  locale: string
) => {
  const milliseconds = Math.max(
    0,
    new Date(endIso).getTime() - new Date(startIso).getTime()
  )
  return milliseconds < 1000
    ? new Intl.NumberFormat(locale, {
        style: "unit",
        unit: "millisecond",
        unitDisplay: "short"
      }).format(milliseconds)
    : new Intl.NumberFormat(locale, {
        style: "unit",
        unit: "second",
        unitDisplay: "short",
        maximumFractionDigits: 1
      }).format(milliseconds / 1000)
}
