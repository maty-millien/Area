import { expoClient } from "@better-auth/expo/client"
import { treaty } from "@elysiajs/eden"
import { createAuthClient } from "better-auth/react"
import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"
import type { App } from "server"

import { normalizeServerAddress, storagePrefixFor } from "../lib/server-address"

const isWeb = Platform.OS === "web"
const configured = process.env.EXPO_PUBLIC_API_URL

const address =
  configured === "same-origin" && typeof window !== "undefined"
    ? window.location.origin
    : (normalizeServerAddress(configured ?? "") ?? "http://localhost:8080")

export const auth = createAuthClient({
  baseURL: address,
  plugins: [
    expoClient({
      storage: SecureStore,
      storagePrefix: storagePrefixFor(address)
    })
  ]
})

export const api = treaty<App>(address, {
  fetch: { credentials: isWeb ? "include" : "omit" },
  headers: async () => (isWeb ? {} : { cookie: await auth.getCookie() })
})

export type Api = typeof api

export const appUrl = (path: string) =>
  isWeb ? `${window.location.origin}${path}` : path
