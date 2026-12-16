import type { ActionType, ReactionType, Service } from "./define"
import { discord } from "./discord"
import { gcalendar } from "./gcalendar"
import { github } from "./github"
import { gmail } from "./gmail"
import { ical } from "./ical"
import { inboxService } from "./inbox"
import { timer } from "./timer"
import { weather } from "./weather"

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
