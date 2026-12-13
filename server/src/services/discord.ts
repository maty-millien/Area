import { Type as t } from "@sinclair/typebox"

import { action, notImplemented, reaction, type Service } from "./define"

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
      parameters: t.Object({ channelId: t.String() }),
      publishes: ["author", "content", "link"],
      poll: notImplemented("discord.new_message")
    })
  ],
  reactions: [
    reaction({
      id: "discord.post_message",
      name: "Post a message in a channel",
      description: "Posts a message as the bot in a channel.",
      parameters: t.Object({ channelId: t.String(), content: t.String() }),
      publishes: ["message_id"],
      run: notImplemented("discord.post_message")
    })
  ]
}
