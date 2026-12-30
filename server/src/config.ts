const providerGroups = [
  ["BREVO_API_KEY", "BREVO_EMAIL_SENDER"],
  ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
  ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"],
  ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_BOT_TOKEN"]
] as const

export const validateStartupConfig = (env: NodeJS.ProcessEnv) => {
  const problems: string[] = []
  const database = URL.parse(env.DATABASE_URL ?? "")
  if (
    !database?.hostname ||
    (database.protocol !== "postgres:" && database.protocol !== "postgresql:")
  )
    problems.push("DATABASE_URL must be a PostgreSQL connection URL")

  const authUrl = URL.parse(env.BETTER_AUTH_URL ?? "")
  if (
    !authUrl?.hostname ||
    (authUrl.protocol !== "http:" && authUrl.protocol !== "https:") ||
    authUrl.username ||
    authUrl.password ||
    authUrl.search ||
    authUrl.hash ||
    authUrl.pathname !== "/" ||
    env.BETTER_AUTH_URL?.endsWith("/")
  )
    problems.push(
      "BETTER_AUTH_URL must be the public HTTP or HTTPS address, without a path or a final slash"
    )

  if ((env.BETTER_AUTH_SECRET?.trim().length ?? 0) < 32)
    problems.push("BETTER_AUTH_SECRET must be at least 32 characters")

  const key = env.CONNECTIONS_KEY ?? ""
  if (!/^[A-Za-z0-9+/_-]{43}=?$/.test(key))
    problems.push("CONNECTIONS_KEY must encode 32 random bytes in base64")

  for (const group of providerGroups) {
    if (!group.some(name => env[name])) continue
    for (const name of group)
      if (!env[name]?.trim())
        problems.push(
          `${name} is required when configuring ${group.join(", ")}`
        )
  }

  const sender = env.BREVO_EMAIL_SENDER
  if (sender?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender))
    problems.push("BREVO_EMAIL_SENDER must be an email address")

  const port = Number(env.PORT ?? 8080)
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    problems.push("PORT must be an integer from 1 to 65535")

  if (problems.length)
    throw new Error(`Invalid server configuration:\n- ${problems.join("\n- ")}`)

  return { port }
}
