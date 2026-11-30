import { treaty } from "@elysiajs/eden"
import type { App } from "server"

export const api = treaty<App>(
  process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8080",
)
