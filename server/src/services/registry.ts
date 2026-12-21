import type {
  ActionType,
  ReactionType,
  Service
} from "@server/src/services/define"
import { discord } from "@server/src/services/discord"
import { gcalendar } from "@server/src/services/gcalendar"
import { github } from "@server/src/services/github"
import { gmail } from "@server/src/services/gmail"
import { ical } from "@server/src/services/ical"
import { inboxService } from "@server/src/services/inbox"
import { timer } from "@server/src/services/timer"
import { weather } from "@server/src/services/weather"

export type Registry = {
  services: Service[]
  actions: Map<string, ActionType>
  reactions: Map<string, ReactionType>
}

export const createRegistry = (services: Service[]): Registry => ({
  services,
  actions: new Map(
    services.flatMap(service => service.actions.map(type => [type.id, type]))
  ),
  reactions: new Map(
    services.flatMap(service => service.reactions.map(type => [type.id, type]))
  )
})

export const registry = createRegistry([
  gmail,
  gcalendar,
  github,
  discord,
  timer,
  ical,
  weather,
  inboxService
])
