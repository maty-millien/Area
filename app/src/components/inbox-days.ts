export type Day<T> = { key: string; date: Date; items: T[] }

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`

export const groupByDay = <T extends { createdAt: string }>(
  items: readonly T[]
) => {
  const days: Day<T>[] = []
  for (const item of items) {
    const date = new Date(item.createdAt)
    const key = dayKey(date)
    const last = days.at(-1)
    if (last?.key === key) last.items.push(item)
    else days.push({ key, date, items: [item] })
  }
  return days
}

export const dayName = (
  date: Date,
  locale: string,
  words: { today: string; yesterday: string },
  now = new Date()
) => {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(date) === dayKey(now)) return words.today
  if (dayKey(date) === dayKey(yesterday)) return words.yesterday
  const text = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" })
  }).format(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
