import { type Static, t } from "elysia"

export const NodeType = t.Object({
  id: t.String(),
  name: t.String(),
  description: t.String(),
  parameters: t.Record(t.String(), t.Unknown()),
  publishes: t.Array(t.String()),
})

export const ServiceType = t.Object({
  id: t.String(),
  name: t.String(),
  auth: t.Union([t.Literal("oauth2"), t.Literal("none")]),
  actions: t.Array(NodeType),
  reactions: t.Array(NodeType),
})

export type ServiceType = Static<typeof ServiceType>

export const catalogue: ServiceType[] = [
  {
    id: "gmail",
    name: "Gmail",
    auth: "oauth2",
    actions: [
      {
        id: "gmail.new_mail",
        name: "New mail matching a search",
        description: "Triggers on each new mail matching a Gmail search query.",
        parameters: t.Object({ query: t.String() }),
        publishes: ["from", "subject", "snippet", "link"],
      },
    ],
    reactions: [
      {
        id: "gmail.send_mail",
        name: "Send a mail",
        description: "Sends a mail from the connected Gmail account.",
        parameters: t.Object({
          to: t.String(),
          subject: t.String(),
          body: t.String(),
        }),
        publishes: ["message_id"],
      },
    ],
  },
  {
    id: "google_calendar",
    name: "Google Calendar",
    auth: "oauth2",
    actions: [
      {
        id: "google_calendar.event_starts_soon",
        name: "Event starts within N minutes",
        description:
          "Triggers when an event of the primary calendar starts within N minutes.",
        parameters: t.Object({ minutes: t.Integer({ minimum: 1 }) }),
        publishes: ["title", "start", "link"],
      },
    ],
    reactions: [
      {
        id: "google_calendar.create_event",
        name: "Create an event",
        description: "Creates an event in the primary calendar.",
        parameters: t.Object({
          title: t.String(),
          start: t.String({ format: "date-time" }),
          durationMinutes: t.Integer({ minimum: 1 }),
        }),
        publishes: ["event_id", "link"],
      },
    ],
  },
  {
    id: "github",
    name: "GitHub",
    auth: "oauth2",
    actions: [
      {
        id: "github.workflow_run_failed",
        name: "Workflow run failed",
        description:
          "Triggers when a GitHub Actions run fails in a repository.",
        parameters: t.Object({ repository: t.String() }),
        publishes: ["branch", "commit", "author_email", "run_url"],
      },
    ],
    reactions: [
      {
        id: "github.create_issue",
        name: "Create an issue",
        description: "Opens an issue in a repository.",
        parameters: t.Object({
          repository: t.String(),
          title: t.String(),
          body: t.String(),
        }),
        publishes: ["issue_url"],
      },
    ],
  },
  {
    id: "discord",
    name: "Discord",
    auth: "oauth2",
    actions: [
      {
        id: "discord.new_message",
        name: "New message in a channel",
        description:
          "Triggers on each new message in a channel the bot can read.",
        parameters: t.Object({ channelId: t.String() }),
        publishes: ["author", "content", "link"],
      },
    ],
    reactions: [
      {
        id: "discord.post_message",
        name: "Post a message in a channel",
        description: "Posts a message as the bot in a channel.",
        parameters: t.Object({ channelId: t.String(), content: t.String() }),
        publishes: ["message_id"],
      },
    ],
  },
  {
    id: "timer",
    name: "Timer",
    auth: "none",
    actions: [
      {
        id: "timer.daily",
        name: "Every day at a time",
        description: "Triggers every day at the given time.",
        parameters: t.Object({
          time: t.String({ pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }),
        }),
        publishes: ["date"],
      },
      {
        id: "timer.every_n_minutes",
        name: "Every N minutes",
        description: "Triggers every N minutes.",
        parameters: t.Object({ minutes: t.Integer({ minimum: 1 }) }),
        publishes: ["time"],
      },
    ],
    reactions: [],
  },
  {
    id: "ical",
    name: "iCal feed",
    auth: "none",
    actions: [
      {
        id: "ical.event_starts_soon",
        name: "Event starts within N minutes",
        description:
          "Triggers when an event of an .ics feed starts within N minutes.",
        parameters: t.Object({
          url: t.String({ format: "uri" }),
          minutes: t.Integer({ minimum: 1 }),
        }),
        publishes: ["title", "start", "location"],
      },
      {
        id: "ical.new_event",
        name: "New event added",
        description: "Triggers when an event appears in an .ics feed.",
        parameters: t.Object({ url: t.String({ format: "uri" }) }),
        publishes: ["title", "start", "location"],
      },
    ],
    reactions: [],
  },
  {
    id: "weather",
    name: "Weather",
    auth: "none",
    actions: [
      {
        id: "weather.rain_tomorrow",
        name: "Rain forecast tomorrow",
        description:
          "Triggers once a day when Open-Meteo forecasts rain tomorrow.",
        parameters: t.Object({ latitude: t.Number(), longitude: t.Number() }),
        publishes: ["precipitation_mm"],
      },
      {
        id: "weather.cold_tomorrow",
        name: "Temperature below a threshold tomorrow",
        description:
          "Triggers once a day when tomorrow's minimum is below the threshold.",
        parameters: t.Object({
          latitude: t.Number(),
          longitude: t.Number(),
          belowCelsius: t.Number(),
        }),
        publishes: ["min_celsius"],
      },
    ],
    reactions: [],
  },
]
