import { afterEach, describe, expect, it, mock, spyOn } from "bun:test"

import { weather } from "@server/src/services/weather"

const context = { userId: "test", signal: new AbortController().signal }

const find = <Type extends { id: string }>(list: Type[], id: string) => {
  const found = list.find(item => item.id === id)
  if (!found) throw new Error(`${id} missing`)
  return found
}

const rain = find(weather.actions, "weather.rain_tomorrow")
const cold = find(weather.actions, "weather.cold_tomorrow")
const current = find(weather.reactions, "weather.current")

const answer = (body: unknown, status = 200) =>
  spyOn(globalThis, "fetch").mockResolvedValue(Response.json(body, { status }))

const forecast = (precipitation: number | null, minimum: number | null) =>
  answer({
    daily: {
      time: ["2026-12-16", "2026-12-17"],
      precipitation_sum: [0, precipitation],
      temperature_2m_min: [5, minimum]
    }
  })

const calledUrl = (input: unknown) =>
  new URL(typeof input === "string" ? input : "http://invalid")

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : "")
  )

const paris = { latitude: 48.85, longitude: 2.35 }

afterEach(() => {
  mock.restore()
})

describe("weather", () => {
  it("triggers on rain tomorrow, keyed by date", async () => {
    const fetch = forecast(3.2, 4)
    expect(await rain.poll(paris, context)).toEqual([
      { id: "2026-12-17", outputs: { precipitation_mm: "3.2" } }
    ])
    const url = calledUrl(fetch.mock.calls[0]?.[0])
    expect(url.host).toBe("api.open-meteo.com")
    expect(url.searchParams.get("latitude")).toBe("48.85")
    expect(url.searchParams.get("forecast_days")).toBe("2")
  })

  it("stays quiet without rain", async () => {
    forecast(0, 4)
    expect(await rain.poll(paris, context)).toEqual([])
    forecast(null, 4)
    expect(await rain.poll(paris, context)).toEqual([])
  })

  it("triggers when tomorrow is below the threshold", async () => {
    forecast(0, -2.5)
    expect(await cold.poll({ ...paris, belowCelsius: 0 }, context)).toEqual([
      { id: "2026-12-17", outputs: { min_celsius: "-2.5" } }
    ])
    forecast(0, 0)
    expect(await cold.poll({ ...paris, belowCelsius: 0 }, context)).toEqual([])
  })

  it("returns the current temperature", async () => {
    const fetch = answer({ current: { temperature_2m: 7.4 } })
    expect(await current.run(paris, context)).toEqual({ temperature: "7.4" })
    const url = calledUrl(fetch.mock.calls[0]?.[0])
    expect(url.searchParams.get("current")).toBe("temperature_2m")
  })

  it("reports Open-Meteo errors", async () => {
    answer({ reason: "bad" }, 400)
    expect(await failure(current.run(paris, context))).toBe(
      "Open-Meteo answered 400"
    )
    answer({ current: {} })
    expect(await failure(current.run(paris, context))).toBe(
      "Unexpected answer from api.open-meteo.com"
    )
  })
})
