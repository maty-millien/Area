import { action, type Service } from "@server/src/services/define"
import { localTime } from "@server/src/services/local-time"
import { Type as t } from "@sinclair/typebox"

const pad = (value: number) => String(value).padStart(2, "0")

const localDate = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const lastDailyOccurrence = (time: string, now = new Date()) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number)
  const occurrence = new Date(now)
  occurrence.setHours(hours, minutes, 0, 0)
  if (occurrence > now) occurrence.setDate(occurrence.getDate() - 1)
  return occurrence
}

export const lastSlot = (minutes: number, now = Date.now()) => {
  const length = minutes * 60_000
  return new Date(Math.floor(now / length) * length)
}

export const timer: Service = {
  id: "timer",
  name: "Timer",
  auth: "none",
  actions: [
    action({
      id: "timer.daily",
      name: "Every day at a time",
      description: "Triggers every day at the given time.",
      parameters: t.Object({
        time: t.String({ pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" })
      }),
      publishes: ["date"],
      poll: ({ time }) => {
        const date = localDate(lastDailyOccurrence(time))
        return Promise.resolve([{ id: `${date} ${time}`, outputs: { date } }])
      }
    }),
    action({
      id: "timer.every_n_minutes",
      name: "Every N minutes",
      description: "Triggers every N minutes.",
      parameters: t.Object({ minutes: t.Integer({ minimum: 1 }) }),
      publishes: ["time"],
      poll: ({ minutes }) => {
        const slot = lastSlot(minutes).toISOString()
        return Promise.resolve([{ id: slot, outputs: { time: slot } }])
      }
    })
  ],
  reactions: [localTime]
}
