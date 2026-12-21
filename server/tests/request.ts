import { treaty } from "@elysiajs/eden"
import { app } from "@server/src/app"
import { auth } from "@server/src/auth"
import { db } from "@server/src/db/client"
import { user } from "@server/src/db/schema"
import { eq } from "drizzle-orm"

export const signIn = async (email: string) => {
  const password = "test-password"
  await db.delete(user).where(eq(user.email, email))
  await auth.api.signUpEmail({ body: { name: "Test", email, password } })
  await db
    .update(user)
    .set({ emailVerified: true })
    .where(eq(user.email, email))
  const response = await auth.api.signInEmail({
    body: { email, password },
    asResponse: true
  })
  const cookie = response.headers.get("set-cookie")?.split(";")[0]
  if (!cookie) throw new Error(`${email} could not sign in`)
  return cookie
}

export const userIdOf = async (email: string) => {
  const [found] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, email))
  if (!found) throw new Error(`${email} is missing`)
  return found.id
}

const cookie = await signIn("test@example.com")

export const { api } = treaty(app, { headers: { cookie } })

export const ok = <T>({ data }: { data: T | null }) => {
  if (data === null) throw new Error("The request failed")
  return data
}

export const request = (
  method: string,
  path: string,
  body?: unknown,
  session: string | null = cookie
) =>
  app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        ...(body ? { "content-type": "application/json" } : {}),
        ...(session ? { cookie: session } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    })
  )

export const workflowInput = (minutes = 5) => ({
  name: "Test",
  graph: {
    trigger: {
      id: "trigger" as const,
      type: "timer.every_n_minutes",
      params: { minutes }
    },
    steps: [
      {
        id: "notify",
        type: "discord.post_message",
        params: { channelId: "123", content: "It is {{ trigger.time }}" }
      }
    ]
  }
})
