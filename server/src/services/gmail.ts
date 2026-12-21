import {
  action,
  notImplemented,
  reaction,
  type Service
} from "@server/src/services/define"
import { Type as t } from "@sinclair/typebox"

export const gmail: Service = {
  id: "gmail",
  name: "Gmail",
  auth: "oauth2",
  provider: "google",
  actions: [
    action({
      id: "gmail.new_mail",
      name: "New mail matching a search",
      description: "Triggers on each new mail matching a Gmail search query.",
      parameters: t.Object({ query: t.String() }),
      publishes: ["from", "subject", "snippet", "link"],
      poll: notImplemented("gmail.new_mail")
    })
  ],
  reactions: [
    reaction({
      id: "gmail.send_mail",
      name: "Send a mail",
      description: "Sends a mail from the connected Gmail account.",
      parameters: t.Object({
        to: t.String(),
        subject: t.String(),
        body: t.String()
      }),
      publishes: ["message_id"],
      run: notImplemented("gmail.send_mail")
    })
  ]
}
