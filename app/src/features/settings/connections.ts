export type ConnectionOutcome =
  | { kind: "connected"; serviceId: string }
  | { kind: "failed"; reason: "cancelled" | "exchange" | "unknown" }

type Param = string | string[] | undefined

const first = (value: Param) => (Array.isArray(value) ? value[0] : value)

const reasons: Record<string, "cancelled" | "exchange"> = {
  access_denied: "cancelled",
  missing_code: "cancelled",
  exchange_failed: "exchange"
}

export const readConnectionOutcome = (params: {
  connected?: Param
  error?: Param
}): ConnectionOutcome | null => {
  const error = first(params.error)
  if (error) return { kind: "failed", reason: reasons[error] ?? "unknown" }
  const connected = first(params.connected)
  return connected ? { kind: "connected", serviceId: connected } : null
}

const decode = (value: string) => {
  try {
    return decodeURIComponent(value.replaceAll("+", " "))
  } catch {
    return value
  }
}

export const readConnectionOutcomeFromUrl = (url: string) => {
  const query = url.split("#")[0]?.split("?")[1] ?? ""
  const params: Record<string, string> = {}
  for (const pair of query.split("&")) {
    const [key = "", value = ""] = pair.split("=")
    if (key && !(key in params)) params[decode(key)] = decode(value)
  }
  return readConnectionOutcome(params)
}

const providers: Record<string, string> = {
  gmail: "google",
  gcalendar: "google"
}

export type ServiceGroup<T> = { id: string; services: T[] }

export const groupServices = <T extends { id: string }>(
  services: readonly T[]
) => {
  const groups: ServiceGroup<T>[] = []
  for (const service of services) {
    const id = providers[service.id] ?? service.id
    const group = groups.find(candidate => candidate.id === id)
    if (group) group.services.push(service)
    else groups.push({ id, services: [service] })
  }
  return groups
}
