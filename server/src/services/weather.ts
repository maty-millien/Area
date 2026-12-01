import { Type as t } from "@sinclair/typebox"
import { action, notImplemented, type Service } from "./define"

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
      parameters: t.Object({ latitude: t.Number(), longitude: t.Number() }),
      publishes: ["precipitation_mm"],
      poll: notImplemented("weather.rain_tomorrow"),
    }),
    action({
      id: "weather.cold_tomorrow",
      name: "Temperature below a threshold tomorrow",
      description:
        "Triggers once a day when tomorrow's minimum is below the threshold.",
      parameters: t.Object({
        latitude: t.Number(),
        longitude: t.Number(),
        belowCelsius: t.Number(),
      }),
      publishes: ["min_celsius"],
      poll: notImplemented("weather.cold_tomorrow"),
    }),
  ],
  reactions: [],
}
