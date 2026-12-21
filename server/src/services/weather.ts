import { action, reaction, type Service } from "@server/src/services/define"
import { requestJson } from "@server/src/services/http"
import { Type as t } from "@sinclair/typebox"

const Latitude = t.Number({ minimum: -90, maximum: 90 })
const Longitude = t.Number({ minimum: -180, maximum: 180 })

const Forecast = t.Object({
  daily: t.Object({
    time: t.Array(t.String()),
    precipitation_sum: t.Array(t.Union([t.Number(), t.Null()])),
    temperature_2m_min: t.Array(t.Union([t.Number(), t.Null()]))
  })
})

const Current = t.Object({
  current: t.Object({ temperature_2m: t.Number() })
})

const describe = (status: number) => `Open-Meteo answered ${status}`

const openMeteo = (query: Record<string, string | number>) =>
  `https://api.open-meteo.com/v1/forecast?${new URLSearchParams(
    Object.entries(query).map(([key, value]) => [key, String(value)])
  ).toString()}`

const tomorrow = async (
  latitude: number,
  longitude: number,
  signal: AbortSignal
) => {
  const { daily } = await requestJson(
    Forecast,
    openMeteo({
      latitude,
      longitude,
      daily: "precipitation_sum,temperature_2m_min",
      timezone: "auto",
      forecast_days: 2
    }),
    { signal, describe }
  )
  const date = daily.time[1]
  if (date === undefined)
    throw new Error("Open-Meteo has no forecast for tomorrow")
  return {
    date,
    precipitation: daily.precipitation_sum[1] ?? null,
    minimum: daily.temperature_2m_min[1] ?? null
  }
}

export const weather: Service = {
  id: "weather",
  name: "Weather",
  auth: "none",
  actions: [
    action({
      id: "weather.rain_tomorrow",
      name: "Rain forecast tomorrow",
      description:
        "Triggers once a day when Open-Meteo forecasts rain tomorrow.",
      parameters: t.Object({ latitude: Latitude, longitude: Longitude }),
      publishes: ["precipitation_mm"],
      poll: async ({ latitude, longitude }, { signal }) => {
        const { date, precipitation } = await tomorrow(
          latitude,
          longitude,
          signal
        )
        if (precipitation === null || precipitation <= 0) return []
        return [
          { id: date, outputs: { precipitation_mm: String(precipitation) } }
        ]
      }
    }),
    action({
      id: "weather.cold_tomorrow",
      name: "Temperature below a threshold tomorrow",
      description:
        "Triggers once a day when tomorrow's minimum is below the threshold.",
      parameters: t.Object({
        latitude: Latitude,
        longitude: Longitude,
        belowCelsius: t.Number()
      }),
      publishes: ["min_celsius"],
      poll: async ({ latitude, longitude, belowCelsius }, { signal }) => {
        const { date, minimum } = await tomorrow(latitude, longitude, signal)
        if (minimum === null || minimum >= belowCelsius) return []
        return [{ id: date, outputs: { min_celsius: String(minimum) } }]
      }
    })
  ],
  reactions: [
    reaction({
      id: "weather.current",
      name: "Get the current temperature",
      description: "Reads the current temperature from Open-Meteo.",
      parameters: t.Object({ latitude: Latitude, longitude: Longitude }),
      publishes: ["temperature"],
      run: async ({ latitude, longitude }, { signal }) => {
        const { current } = await requestJson(
          Current,
          openMeteo({ latitude, longitude, current: "temperature_2m" }),
          { signal, describe }
        )
        return { temperature: String(current.temperature_2m) }
      }
    })
  ]
}
