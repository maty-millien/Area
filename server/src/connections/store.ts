import { open, seal } from "@server/src/connections/crypto"
import {
  parseTokens,
  ReconnectNeeded,
  refreshTokens,
  type Tokens
} from "@server/src/connections/oauth"
import { type ProviderId, providers } from "@server/src/connections/providers"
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

const readConnection = async (userId: string, provider: ProviderId) => {
  const [row] = await db
    .select()
    .from(connections)
    .where(owned(userId, provider))
  return (
    row && { row, tokens: parseTokens(open(row, context(userId, provider))) }
  )
}

export const readTokens = async (
  userId: string,
  provider: ProviderId
): Promise<Tokens | undefined> =>
  (await readConnection(userId, provider))?.tokens

const refreshMarginMs = 5 * 60_000
const refreshing = new Map<string, Promise<Tokens | undefined>>()

const expiresWithin = ({ expiresAt }: Tokens, marginMs: number) =>
  expiresAt !== undefined && expiresAt - Date.now() <= marginMs

const refreshConnection = async (
  userId: string,
  provider: ProviderId
): Promise<Tokens | undefined> => {
  const connection = await readConnection(userId, provider)
  if (!connection || !expiresWithin(connection.tokens, refreshMarginMs))
    return connection?.tokens
  const { row, tokens } = connection
  let renewed: Tokens
  try {
    renewed = await refreshTokens(provider, tokens)
  } catch (error) {
    const latest = await readConnection(userId, provider)
    if (!latest?.row.iv.equals(row.iv)) return latest?.tokens
    const revoked = error instanceof ReconnectNeeded && tokens.refreshToken
    if (revoked || expiresWithin(tokens, 0)) throw error
    return tokens
  }
  const updated = await db
    .update(connections)
    .set({
      ...seal(JSON.stringify(renewed), context(userId, provider)),
      updatedAt: new Date()
    })
    .where(and(eq(connections.id, row.id), eq(connections.iv, row.iv)))
    .returning({ id: connections.id })
  return updated.length > 0 ? renewed : readTokens(userId, provider)
}

export const freshTokens = async (
  userId: string,
  provider: ProviderId
): Promise<Tokens | undefined> => {
  const tokens = await readTokens(userId, provider)
  if (
    !tokens ||
    !providers[provider].refreshes ||
    !expiresWithin(tokens, refreshMarginMs)
  )
    return tokens
  const key = context(userId, provider)
  const pending =
    refreshing.get(key) ??
    refreshConnection(userId, provider).finally(() => refreshing.delete(key))
  refreshing.set(key, pending)
  return pending
}
