import { t } from "elysia"
import type { ActionType, ReactionType, Service } from "../services/define"

const NodeType = t.Object({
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

const describeNode = ({
  id,
  name,
  description,
  parameters,
  publishes,
}: ActionType | ReactionType) => ({
  id,
  name,
  description,
  parameters,
  publishes: [...publishes],
})

export const describeService = ({
  id,
  name,
  auth,
  actions,
  reactions,
}: Service) => ({
  id,
  name,
  auth,
  actions: actions.map(describeNode),
  reactions: reactions.map(describeNode),
})
