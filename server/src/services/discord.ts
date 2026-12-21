import {
  action,
  type NodeContext,
  reaction,
  type Service
} from "@server/src/services/define"
import { connectedTokens, requestJson } from "@server/src/services/http"
import { Type as t } from "@sinclair/typebox"

const api = "https://discord.com/api/v10"
const snowflakePattern = "^\\d{1,20}$"
const ChannelId = t.String({ pattern: snowflakePattern })

const Channel = t.Object({ guild_id: t.Optional(t.String()) })

const Message = t.Object({
  id: t.String(),
  content: t.String(),
  author: t.Object({
    username: t.String(),
    global_name: t.Optional(t.Union([t.String(), t.Null()])),
    bot: t.Optional(t.Boolean())
  })
})

const describe = (status: number) =>
  status === 401
    ? "The Discord bot token is invalid"
    : status === 403 || status === 404
      ? "The AREA bot can't access this channel"
      : `Discord answered ${status}`

const botRequest = (
  path: string,
  signal: AbortSignal,
  init: RequestInit = {}
) => {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token) throw new Error("Discord is not configured on this server")
  return {
    url: `${api}${path}`,
    init: {
      ...init,
      signal,
      headers: {
        authorization: `Bot ${token}`,
        ...(init.body ? { "content-type": "application/json" } : {})
      },
      describe
    }
  }
}

const allowedChannel = async (
  channelId: string,
  { userId, signal }: NodeContext
) => {
  if (!new RegExp(snowflakePattern).test(channelId))
    throw new Error(`"${channelId}" is not a Discord channel id`)
  const { guildId } = await connectedTokens(userId, "discord")
  if (!guildId) throw new Error("Reconnect Discord and add the bot to a server")
  const { url, init } = botRequest(`/channels/${channelId}`, signal)
  const channel = await requestJson(Channel, url, init)
  if (channel.guild_id !== guildId)
    throw new Error(
      "This channel is not in the Discord server you connected to AREA"
    )
  return guildId
}

export const discord: Service = {
  id: "discord",
  name: "Discord",
  auth: "oauth2",
  provider: "discord",
  actions: [
    action({
      id: "discord.new_message",
      name: "New message in a channel",
      description:
        "Triggers on each new message in a channel the bot can read.",
      parameters: t.Object({ channelId: ChannelId }),
      publishes: ["author", "content", "link"],
      poll: async ({ channelId }, context) => {
        const guildId = await allowedChannel(channelId, context)
        const { url, init } = botRequest(
          `/channels/${channelId}/messages?limit=50`,
          context.signal
        )
        const messages = await requestJson(t.Array(Message), url, init)
        return messages
          .filter(message => !message.author.bot)
          .map(message => ({
            id: message.id,
            outputs: {
              author: message.author.global_name ?? message.author.username,
              content: message.content,
              link: `https://discord.com/channels/${guildId}/${channelId}/${message.id}`
            }
          }))
      }
    })
  ],
  reactions: [
    reaction({
      id: "discord.post_message",
      name: "Post a message in a channel",
      description: "Posts a message as the bot in a channel.",
      parameters: t.Object({
        channelId: ChannelId,
        content: t.String({ minLength: 1, maxLength: 2000 })
      }),
      publishes: ["message_id"],
      run: async ({ channelId, content }, context) => {
        await allowedChannel(channelId, context)
        const { url, init } = botRequest(
          `/channels/${channelId}/messages`,
          context.signal,
          {
            method: "POST",
            body: JSON.stringify({
              content: content.slice(0, 2000),
              allowed_mentions: { parse: [] }
            })
          }
        )
        const message = await requestJson(
          t.Object({ id: t.String() }),
          url,
          init
        )
        return { message_id: message.id }
      }
    })
  ]
}
