import { treaty } from "@elysiajs/eden"
import type { App } from "server"

const apiUrl = process.env.EXPO_PUBLIC_API_URL

export const api = treaty<App>(
  apiUrl === "same-origin" && typeof window !== "undefined"
    ? window.location.origin
    : (apiUrl ?? "http://localhost:8080")
)
