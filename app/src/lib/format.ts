export const formatDateTime = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "medium"
  }).format(new Date(iso))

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
