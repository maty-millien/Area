const isLocal = /^(localhost|[\d.]+)(?=[:/]|$)/i

export const normalizeServerAddress = (input: string): string | null => {
  const trimmed = input.trim()
  if (trimmed.length === 0) return null
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `${isLocal.test(trimmed) ? "http" : "https"}://${trimmed}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (url.hostname.length === 0) return null
  if (url.search || url.hash || url.username || url.password) return null
  const path = url.pathname.replace(/\/+$/, "")
  return `${url.protocol}//${url.host}${path}`
}

export const storagePrefixFor = (address: string) =>
  `area_${address.replace(/^https:\/\//, "").replace(/[^A-Za-z0-9.-]/g, "_")}`

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null

export const isAreaAnswer = (answer: unknown) =>
  isObject(answer) &&
  typeof answer.schemaVersion === "number" &&
  isObject(answer.server) &&
  Array.isArray(answer.server.services)

export const htmlAsNotFound = (response: Response) =>
  response.ok && response.headers.get("content-type")?.startsWith("text/html")
    ? new Response(null, { status: 404 })
    : response
