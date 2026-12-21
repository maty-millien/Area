import type { ProviderId } from "@server/src/connections/providers"
import type { Static, TObject } from "@sinclair/typebox"
import { t } from "elysia/type-system"

export type Outputs<Key extends string = string> = Record<Key, string>

export type NodeContext = { userId: string; signal: AbortSignal }

export type TriggerEvent<Key extends string = string> = {
  id: string
  outputs: Outputs<Key>
}

type NodeInfo<Params extends TObject, Key extends string> = {
  id: string
  name: string
  description: string
  parameters: Params
  publishes: readonly Key[]
}

export type ActionType<
  Params extends TObject = TObject,
  Key extends string = string
> = NodeInfo<Params, Key> & {
  poll(
    this: void,
    params: Static<Params>,
    context: NodeContext
  ): Promise<TriggerEvent<Key>[]>
}

export type ReactionType<
  Params extends TObject = TObject,
  Key extends string = string
> = NodeInfo<Params, Key> & {
  run(
    this: void,
    params: Static<Params>,
    context: NodeContext
  ): Promise<Outputs<Key>>
}

export type Service = {
  id: string
  name: string
  actions: ActionType[]
  reactions: ReactionType[]
} & ({ auth: "none" } | { auth: "oauth2"; provider: ProviderId })

export const action = <Params extends TObject, const Key extends string>(
  type: ActionType<Params, Key>
): ActionType => type

export const reaction = <Params extends TObject, const Key extends string>(
  type: ReactionType<Params, Key>
): ReactionType => type

export const notImplemented = (id: string) => () =>
  Promise.reject(new Error(`${id} is not implemented yet`))

const NodeType = t.Object({
  id: t.String(),
  name: t.String(),
  description: t.String(),
  parameters: t.Record(t.String(), t.Unknown()),
  publishes: t.Array(t.String())
})

export const ServiceType = t.Object({
  id: t.String(),
  name: t.String(),
  auth: t.Union([t.Literal("oauth2"), t.Literal("none")]),
  actions: t.Array(NodeType),
  reactions: t.Array(NodeType)
})

const describeNode = ({
  id,
  name,
  description,
  parameters,
  publishes
}: ActionType | ReactionType) => ({
  id,
  name,
  description,
  parameters,
  publishes: [...publishes]
})

export const describeService = ({
  id,
  name,
  auth,
  actions,
  reactions
}: Service) => ({
  id,
  name,
  auth,
  actions: actions.map(describeNode),
  reactions: reactions.map(describeNode)
})
