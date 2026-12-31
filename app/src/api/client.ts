import { expoClient } from "@better-auth/expo/client"
import { treaty } from "@elysiajs/eden"
import { createAuthClient } from "better-auth/client"
import { emailOTPClient } from "better-auth/client/plugins"
import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"
import type { App } from "server"

import {
  htmlAsNotFound,
  normalizeServerAddress,
  storagePrefixFor
} from "@/src/api/server-address"

const isWeb = Platform.OS === "web"
const configured = process.env.EXPO_PUBLIC_API_URL

export const canChangeServer = !isWeb

export const defaultServerAddress =
  configured === "same-origin" && typeof window !== "undefined"
    ? window.location.origin
    : (normalizeServerAddress(configured ?? "") ?? "http://localhost:8080")

const fetchApi = async (input: string | URL | Request, init?: RequestInit) =>
  htmlAsNotFound(await fetch(input instanceof URL ? input.href : input, init))

const fetchOrFail = (input: string | URL | Request, init?: RequestInit) =>
  fetchApi(input, init).catch(() => new Response(null, { status: 503 }))

export const createClients = (address: string) => {
  const auth = createAuthClient({
    baseURL: address,
    fetchOptions: { customFetchImpl: fetchOrFail },
    plugins: [
      emailOTPClient(),
      expoClient({
        storage: SecureStore,
        storagePrefix: storagePrefixFor(address)
      })
    ]
  })
  const api = treaty<App>(address, {
    fetcher: Object.assign(fetchApi, { preconnect: fetch.preconnect }),
    fetch: { credentials: isWeb ? "include" : "omit" },
    headers: async () => (isWeb ? {} : { cookie: await auth.getCookie() })
  })
  return { auth, api }
}

export type Clients = ReturnType<typeof createClients>
export type Api = Clients["api"]

export const appUrl = (path: string) =>
  isWeb ? `${window.location.origin}${path}` : path
