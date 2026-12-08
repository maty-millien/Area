import { expoClient } from "@better-auth/expo/client"
import { treaty } from "@elysiajs/eden"
import { createAuthClient } from "better-auth/react"
import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"
import type { App } from "server"

const apiUrl = process.env.EXPO_PUBLIC_API_URL
const isWeb = Platform.OS === "web"

const serverUrl =
  apiUrl === "same-origin" && typeof window !== "undefined"
    ? window.location.origin
    : (apiUrl ?? "http://localhost:8080")

export const auth = createAuthClient({
  baseURL: serverUrl,
  plugins: [expoClient({ storage: SecureStore })]
})

export const api = treaty<App>(serverUrl, {
  fetch: { credentials: isWeb ? "include" : "omit" },
  headers: async () => (isWeb ? {} : { cookie: await auth.getCookie() })
})

export const appUrl = (path: string) =>
  isWeb ? `${window.location.origin}${path}` : path

export type Failure = {
  field?: "name" | "email" | "password"
  title: string
  body?: string
  resend?: boolean
}

const failures: Record<string, Failure> = {
  INVALID_EMAIL: { field: "email", title: "Enter a valid email address" },
  PASSWORD_TOO_SHORT: { field: "password", title: "Use at least 8 characters" },
  PASSWORD_TOO_LONG: { field: "password", title: "Use at most 128 characters" },
  INVALID_EMAIL_OR_PASSWORD: { title: "Wrong email or password" },
  EMAIL_NOT_VERIFIED: {
    title: "Confirm your email first",
    body: "Open the link we sent when you created your account.",
    resend: true
  },
  PROVIDER_NOT_FOUND: { title: "Google sign-in isn't set up on this server" },
  account_not_linked: {
    title: "Google sign-in failed",
    body: "This email has an account that isn't confirmed yet. Confirm it, then try again."
  }
}

export const describe = (error: { code?: string; message?: string }) =>
  failures[error.code ?? ""] ?? {
    title: "Something went wrong",
    body: error.message ?? "The server didn't answer. Try again in a moment."
  }
