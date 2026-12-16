import { and, desc, eq } from "drizzle-orm"
import { Elysia, t } from "elysia"

import { db, isUuid } from "../db/client"
import { inbox } from "../db/schema"
import { ErrorBody } from "../errors"
import { signedIn } from "../session"

const Item = t.Object({
  id: t.String(),
  message: t.String(),
  task: t.Boolean(),
  createdAt: t.String({ format: "date-time" })
})

export const inboxRoutes = new Elysia({ prefix: "/inbox" })
  .use(signedIn)
  .get(
    "",
    async ({ user }) => {
      const items = await db
        .select()
        .from(inbox)
        .where(eq(inbox.userId, user.id))
        .orderBy(desc(inbox.createdAt))
        .limit(100)
      return items.map(({ id, message, task, createdAt }) => ({
        id,
        message,
        task,
        createdAt: createdAt.toISOString()
      }))
    },
    {
      signedIn: true,
      response: { 200: t.Array(Item), 401: ErrorBody },
      detail: {
        tags: ["Inbox"],
        summary: "Latest 100 outstanding tasks and notifications"
      }
    }
  )
  .delete(
    "",
    async ({ user, status }) => {
      await db
        .delete(inbox)
        .where(and(eq(inbox.userId, user.id), eq(inbox.task, false)))
      return status(204, undefined)
    },
    {
      signedIn: true,
      response: { 204: t.Void(), 401: ErrorBody },
      detail: {
        tags: ["Inbox"],
        summary: "Dismiss every notification",
        description: "Tasks stay in the inbox until they are completed."
      }
    }
  )
  .delete(
    "/:id",
    async ({ user, params, status }) => {
      if (isUuid(params.id))
        await db
          .delete(inbox)
          .where(and(eq(inbox.userId, user.id), eq(inbox.id, params.id)))
      return status(204, undefined)
    },
    {
      signedIn: true,
      params: t.Object({ id: t.String() }),
      response: { 204: t.Void(), 401: ErrorBody },
      detail: {
        tags: ["Inbox"],
        summary: "Complete a task or dismiss a notification"
      }
    }
  )
