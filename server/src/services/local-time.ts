import { reaction } from "@server/src/services/define"
import { Type as t } from "@sinclair/typebox"

export const localTime = reaction({
  id: "timer.local_time",
  name: "Convert to local time",
  description: "Convert a Timer timestamp to a time zone such as Europe/Paris.",
  parameters: t.Object({
    timestamp: t.String({ format: "date-time" }),
    timeZone: t.String({ minLength: 1, maxLength: 80 })
  }),
  publishes: ["time", "weekday"],
  run: ({ timestamp, timeZone }) => {
    const date = new Date(timestamp)
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(date)
    const weekday = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "long"
    }).format(date)
    return Promise.resolve({ time, weekday })
  }
})
