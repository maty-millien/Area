import { reaction, type Service } from "@server/src/services/define"
import { Type as t } from "@sinclair/typebox"

const deliver = (task: boolean) =>
  reaction({
    id: task ? "inbox.create_task" : "inbox.notify",
    name: task ? "Create a task" : "Send a notification",
    description: task
      ? "Adds a task to your AREA inbox until you mark it done."
      : "Saves a notification to your AREA inbox.",
    parameters: t.Object({
      message: t.String({ minLength: 1, maxLength: 2000 })
    }),
    publishes: ["id"],
    run: async ({ message }, { userId, signal }) => {
      signal.throwIfAborted()
      const { db } = await import("@server/src/db/client")
      const { inbox } = await import("@server/src/db/schema")
      const [entry] = await db
        .insert(inbox)
        .values({ userId, message, task })
        .returning({ id: inbox.id })
      if (!entry) throw new Error("Could not deliver the inbox item")
      return entry
    }
  })

export const inboxService: Service = {
  id: "inbox",
  name: "AREA Inbox",
  auth: "none",
  actions: [],
  reactions: [deliver(false), deliver(true)]
}
