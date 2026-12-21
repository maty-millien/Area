import { open, seal } from "@server/src/connections/crypto"
import { parseTokens, type Tokens } from "@server/src/connections/oauth"
import type { ProviderId } from "@server/src/connections/providers"
import { db } from "@server/src/db/client"
import { connections } from "@server/src/db/schema"
import { and, eq } from "drizzle-orm"

const context = (userId: string, provider: ProviderId) =>
  `${userId}:${provider}`

const owned = (userId: string, provider: ProviderId) =>
  and(eq(connections.userId, userId), eq(connections.provider, provider))

export const saveTokens = async (
  userId: string,
  provider: ProviderId,
  tokens: Tokens
) => {
  const sealed = seal(JSON.stringify(tokens), context(userId, provider))
  await db
    .insert(connections)
    .values({ userId, provider, ...sealed })
    .onConflictDoUpdate({
      target: [connections.userId, connections.provider],
      set: { ...sealed, updatedAt: new Date() }
    })
}

export const removeConnection = (userId: string, provider: ProviderId) =>
  db.delete(connections).where(owned(userId, provider))

export const connectedProviders = async (userId: string) =>
  new Set(
    (
      await db
        .select({ provider: connections.provider })
        .from(connections)
        .where(eq(connections.userId, userId))
    ).map(row => row.provider)
  )

export const readTokens = async (
  userId: string,
  provider: ProviderId
): Promise<Tokens | undefined> => {
  const [row] = await db
    .select()
    .from(connections)
    .where(owned(userId, provider))
  return row && parseTokens(open(row, context(userId, provider)))
}
