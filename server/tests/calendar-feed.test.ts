import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  spyOn
} from "bun:test"
import dns from "node:dns"
import http from "node:http"

import { fetchCalendar } from "../src/services/calendar-feed"

const signal = new AbortController().signal
const publicAddress = "93.184.215.14"
const calendar = "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n"

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : "")
  )

const resolveTo = (...addresses: string[]) => {
  function fakeLookup(
    hostname: string,
    family: number
  ): Promise<dns.LookupAddress>
  function fakeLookup(
    hostname: string,
    options: dns.LookupOneOptions
  ): Promise<dns.LookupAddress>
  function fakeLookup(
    hostname: string,
    options: dns.LookupAllOptions
  ): Promise<dns.LookupAddress[]>
  function fakeLookup(
    hostname: string,
    options: dns.LookupOptions
  ): Promise<dns.LookupAddress | dns.LookupAddress[]>
  function fakeLookup(hostname: string): Promise<dns.LookupAddress>
  function fakeLookup(): Promise<dns.LookupAddress | dns.LookupAddress[]> {
    return Promise.resolve(
      addresses.map(address => ({
        address,
        family: address.includes(":") ? 6 : 4
      }))
    )
  }
  return spyOn(dns.promises, "lookup").mockImplementation(fakeLookup)
}

let server: http.Server
let port = 0
const seen: { host?: string; path?: string }[] = []
const hosts: string[] = []
const original = http.request

function fakeRequest(
  options: string | URL | http.RequestOptions,
  callback?: (response: http.IncomingMessage) => void
): http.ClientRequest
function fakeRequest(
  url: string | URL,
  options: http.RequestOptions,
  callback?: (response: http.IncomingMessage) => void
): http.ClientRequest
function fakeRequest(options: string | URL | http.RequestOptions) {
  if (typeof options === "string" || options instanceof URL)
    throw new Error("Expected request options")
  seen.push({
    host: options.host ?? undefined,
    path: options.path ?? undefined
  })
  return original({ ...options, host: "127.0.0.1", port })
}

const routeToServer = () =>
  spyOn(http, "request").mockImplementation(fakeRequest)

beforeAll(async () => {
  server = http.createServer((request, response) => {
    const path = request.url ?? ""
    hosts.push(request.headers.host ?? "")
    if (path.startsWith("/ok")) return response.end(calendar)
    if (path === "/redirect") {
      response.writeHead(302, { Location: "http://127.0.0.1/secret" })
      return response.end()
    }
    if (path === "/missing") {
      response.writeHead(404)
      return response.end()
    }
    if (path === "/huge") {
      response.writeHead(200)
      const chunk = Buffer.alloc(1024 * 1024, 65)
      for (let index = 0; index < 6; index++) response.write(chunk)
      return response.end()
    }
    if (path === "/declared") {
      response.writeHead(200, { "Content-Length": String(50 * 1024 * 1024) })
      return response.write("x")
    }
    if (path === "/gzip") {
      response.writeHead(200, { "Content-Encoding": "gzip" })
      return response.end("x")
    }
    if (path.startsWith("/slow")) return
    response.writeHead(500)
    response.end()
  })
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve))
  const address = server.address()
  if (address && typeof address === "object") port = address.port
})

afterAll(() => {
  server.closeAllConnections()
  server.close()
})

afterEach(() => {
  mock.restore()
  seen.length = 0
  hosts.length = 0
})

describe("fetchCalendar url checks", () => {
  it("rejects schemes other than http and https", async () => {
    const urls = ["file:///etc/passwd", "ftp://example.com/a.ics", "nope"]
    const messages = await Promise.all(
      urls.map(url => failure(fetchCalendar(url, signal)))
    )
    for (const message of messages) expect(message).toMatch(/^Calendar URL/)
  })

  it("rejects credentials without echoing them", async () => {
    const message = await failure(
      fetchCalendar("https://user:hunter2@example.com/a.ics", signal)
    )
    expect(message).toBe("Calendar URL must not contain credentials")
  })

  it("rejects private address literals", async () => {
    const urls = [
      "http://127.0.0.1/",
      "http://10.1.2.3/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://169.254.169.254/latest/meta-data",
      "http://168.63.129.16/machine",
      "http://100.64.0.1/",
      "http://0.0.0.0/",
      "http://224.0.0.1/",
      "http://2130706433/",
      "http://0x7f.1/",
      "http://[::1]/",
      "http://[::]/",
      "http://[fe80::1]/",
      "http://[fc00::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://[::ffff:a9fe:a9fe]/",
      "http://[64:ff9b::7f00:1]/",
      "http://[2001:db8::1]/",
      "http://[2002:7f00:1::]/"
    ]
    const messages = await Promise.all(
      urls.map(url => failure(fetchCalendar(url, signal)))
    )
    expect(new Set(messages)).toEqual(
      new Set(["Calendar address is not public"])
    )
  })

  it("rejects a host when any resolved address is private", async () => {
    const lookup = resolveTo(publicAddress, "10.0.0.5")
    const message = await failure(
      fetchCalendar("https://calendar.example/secret-token.ics", signal)
    )
    expect(message).toBe("Calendar address is not public")
    expect(lookup).toHaveBeenCalledWith("calendar.example", {
      all: true,
      verbatim: true
    })
  })

  it("rejects hosts resolving to loopback", async () => {
    resolveTo("::1")
    expect(await failure(fetchCalendar("http://localhost/a.ics", signal))).toBe(
      "Calendar address is not public"
    )
  })

  it("reports resolution failures without the url", async () => {
    spyOn(dns.promises, "lookup").mockRejectedValue(
      new Error("getaddrinfo ENOTFOUND secret.example")
    )
    const message = await failure(
      fetchCalendar("https://secret.example/token.ics", signal)
    )
    expect(message).toBe("Calendar host could not be resolved")
  })
})

describe("fetchCalendar download", () => {
  it("connects to the pinned address with the original host header", async () => {
    resolveTo(publicAddress, "2606:2800:21f:cb07:6820:80da:af6b:8b2c")
    routeToServer()
    const text = await fetchCalendar(
      "http://calendar.example/ok?token=abc",
      signal
    )
    expect(text).toBe(calendar)
    expect(seen).toEqual([{ host: publicAddress, path: "/ok?token=abc" }])
    expect(hosts).toEqual(["calendar.example"])
  })

  it("rejects redirects", async () => {
    resolveTo(publicAddress)
    routeToServer()
    expect(
      await failure(fetchCalendar("http://calendar.example/redirect", signal))
    ).toBe("Calendar URL redirects, use the final address")
  })

  it("rejects error statuses", async () => {
    resolveTo(publicAddress)
    routeToServer()
    expect(
      await failure(fetchCalendar("http://calendar.example/missing", signal))
    ).toBe("Calendar answered with status 404")
  })

  it("caps the body size", async () => {
    resolveTo(publicAddress)
    routeToServer()
    expect(
      await failure(fetchCalendar("http://calendar.example/huge", signal))
    ).toBe("Calendar is too large")
    expect(
      await failure(fetchCalendar("http://calendar.example/declared", signal))
    ).toBe("Calendar is too large")
  })

  it("rejects compressed answers", async () => {
    resolveTo(publicAddress)
    routeToServer()
    expect(
      await failure(fetchCalendar("http://calendar.example/gzip", signal))
    ).toBe("Calendar answer uses an unsupported encoding")
  })

  it("stops when the caller aborts", async () => {
    resolveTo(publicAddress)
    routeToServer()
    const controller = new AbortController()
    const pending = failure(
      fetchCalendar(
        "http://calendar.example/slow?token=secret",
        controller.signal
      )
    )
    setTimeout(() => controller.abort(), 50)
    const message = await pending
    expect(message).toBe("Calendar request was cancelled")
    expect(message).not.toContain("secret")
  })
})
