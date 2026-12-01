import { Type as t } from "@sinclair/typebox"
import { action, notImplemented, type Service } from "./define"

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
        time: t.String({ pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }),
      }),
      publishes: ["date"],
      poll: notImplemented("timer.daily"),
    }),
    action({
      id: "timer.every_n_minutes",
      name: "Every N minutes",
      description: "Triggers every N minutes.",
      parameters: t.Object({ minutes: t.Integer({ minimum: 1 }) }),
      publishes: ["time"],
      poll: notImplemented("timer.every_n_minutes"),
    }),
  ],
  reactions: [],
}
