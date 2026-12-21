import dns from "node:dns"
import http from "node:http"
import https from "node:https"
import { isIP } from "node:net"

const maxBytes = 5 * 1024 * 1024
const timeoutMs = 10_000

const blockedV4: [number, number][] = [
  [0x00000000, 8],
  [0x0a000000, 8],
  [0x64400000, 10],
  [0x7f000000, 8],
  [0xa83f8110, 32],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0000000, 24],
  [0xc0000200, 24],
  [0xc0586300, 24],
  [0xc0a80000, 16],
  [0xc6120000, 15],
  [0xc6336400, 24],
  [0xcb007100, 24],
  [0xe0000000, 4],
  [0xf0000000, 4]
]

const inRange = (value: number, base: number, bits: number) =>
  bits === 0 || value >>> (32 - bits) === base >>> (32 - bits)

const publicV4 = (address: string) => {
  const parts = address.split(".").map(Number)
  const value =
    (((parts[0] ?? 0) << 24) |
      ((parts[1] ?? 0) << 16) |
      ((parts[2] ?? 0) << 8) |
      (parts[3] ?? 0)) >>>
    0
  return !blockedV4.some(([base, bits]) => inRange(value, base, bits))
}

const expandV6 = (address: string) => {
  let text = address.toLowerCase().split("%")[0] ?? ""
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(text)?.[1]
  if (v4) {
    const [a = 0, b = 0, c = 0, d = 0] = v4.split(".").map(Number)
    text = text.replace(
      v4,
      `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
    )
  }
  const [head = "", tail] = text.split("::")
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const fill =
    tail === undefined
      ? []
      : Array.from({ length: 8 - left.length - right.length }, () => "0")
  return [...left, ...fill, ...right].map(part => Number.parseInt(part, 16))
}

const publicV6 = (address: string) => {
  const groups = expandV6(address)
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] =
    groups
  if (groups.length !== 8) return false
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff)
    return publicV4(`${g6 >> 8}.${g6 & 0xff}.${g7 >> 8}.${g7 & 0xff}`)
  if ((g0 & 0xe000) !== 0x2000) return false
  if (g0 === 0x2001 && g1 < 0x0200) return false
  if (g0 === 0x2001 && g1 === 0x0db8) return false
  if (g0 === 0x2002) return false
  if ((g0 & 0xfff0) === 0x3ff0) return false
  return true
}

const isPublicAddress = (address: string) => {
  const family = isIP(address)
  if (family === 4) return publicV4(address)
  if (family === 6) return publicV6(address)
  return false
}

const abortReason = (signal: AbortSignal) =>
  signal.reason instanceof Error
    ? signal.reason
    : new Error("Calendar request was cancelled")

const abortable = <Value>(promise: Promise<Value>, signal: AbortSignal) =>
  new Promise<Value>((resolve, reject) => {
    if (signal.aborted) return reject(abortReason(signal))
    const onAbort = () => reject(abortReason(signal))
    signal.addEventListener("abort", onAbort, { once: true })
    promise.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onAbort)
    })
  })

const resolvePublic = async (hostname: string, signal: AbortSignal) => {
  const literal = hostname.replace(/^\[|\]$/g, "")
  if (isIP(literal)) {
    if (!isPublicAddress(literal))
      throw new Error("Calendar address is not public")
    return { address: literal, family: isIP(literal) }
  }
  const results = await abortable(
    dns.promises.lookup(literal, { all: true, verbatim: true }),
    signal
  ).catch((error: unknown) => {
    if (signal.aborted) throw error
    throw new Error("Calendar host could not be resolved")
  })
  const first = results[0]
  if (!first || results.some(entry => !isPublicAddress(entry.address)))
    throw new Error("Calendar address is not public")
  return first
}

const parseUrl = (url: string) => {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error("Calendar URL is invalid")
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
    throw new Error("Calendar URL must use http or https")
  if (parsed.username || parsed.password)
    throw new Error("Calendar URL must not contain credentials")
  if (!parsed.hostname) throw new Error("Calendar URL is invalid")
  return parsed
}

const describeFailure = (error: unknown, signal: AbortSignal) => {
  if (signal.aborted)
    return signal.reason instanceof DOMException &&
      signal.reason.name === "TimeoutError"
      ? new Error("Calendar request timed out")
      : new Error("Calendar request was cancelled")
  if (error instanceof Error && error.message.startsWith("Calendar "))
    return error
  return new Error("Calendar could not be fetched")
}

const download = (
  parsed: URL,
  target: { address: string; family: number },
  signal: AbortSignal
) =>
  new Promise<string>((resolve, reject) => {
    const secure = parsed.protocol === "https:"
    const hostname = parsed.hostname.replace(/^\[|\]$/g, "")
    const options: https.RequestOptions = {
      host: target.address,
      family: target.family,
      port: parsed.port || (secure ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      method: "GET",
      headers: {
        Host: parsed.host,
        Accept: "text/calendar, text/plain;q=0.9, */*;q=0.1",
        "Accept-Encoding": "identity",
        "User-Agent": "Area-Calendar/1.0"
      },
      signal,
      agent: false
    }
    if (secure) {
      options.servername = isIP(hostname) ? undefined : hostname
      options.rejectUnauthorized = true
    }
    const request = (secure ? https : http).request(options)
    request.on("response", response => {
      const status = response.statusCode ?? 0
      const fail = (message: string) => {
        response.destroy()
        reject(new Error(message))
      }
      if (status >= 300 && status < 400)
        return fail("Calendar URL redirects, use the final address")
      if (status < 200 || status >= 300)
        return fail(`Calendar answered with status ${status}`)
      const encoding = response.headers["content-encoding"]
      if (encoding && encoding !== "identity")
        return fail("Calendar answer uses an unsupported encoding")
      const declared = Number(response.headers["content-length"])
      if (declared > maxBytes) return fail("Calendar is too large")
      const chunks: Buffer[] = []
      let size = 0
      response.on("data", (chunk: Buffer) => {
        size += chunk.length
        if (size > maxBytes) return fail("Calendar is too large")
        chunks.push(chunk)
      })
      response.on("end", () => {
        if (size > maxBytes) return
        resolve(new TextDecoder().decode(Buffer.concat(chunks)))
      })
      response.on("error", reject)
    })
    const stop = () => {
      request.destroy()
      reject(abortReason(signal))
    }
    signal.addEventListener("abort", stop, { once: true })
    request.on("close", () => signal.removeEventListener("abort", stop))
    request.on("error", reject)
    request.end()
  })

export const fetchCalendar = async (url: string, signal: AbortSignal) => {
  const parsed = parseUrl(url)
  const combined = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
  try {
    const target = await resolvePublic(parsed.hostname, combined)
    return await download(parsed, target, combined)
  } catch (error) {
    throw describeFailure(error, combined)
  }
}
