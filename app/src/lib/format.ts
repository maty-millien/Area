import type { TFunction } from "i18next"

export const formatDateTime = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "medium"
  }).format(new Date(iso))

const relativeSteps = [
  ["seconds", 60],
  ["minutes", 60],
  ["hours", 24],
  ["days", 7],
  ["weeks", 4.35],
  ["months", 12]
] as const

export const formatRelative = (iso: string, t: TFunction, now = Date.now()) => {
  let value = (now - new Date(iso).getTime()) / 1000
  if (value < 45) return t("time.now")
  for (const [unit, size] of relativeSteps) {
    if (value < size) return t(`time.${unit}`, { count: Math.round(value) })
    value /= size
  }
  return t("time.years", { count: Math.round(value) })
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
