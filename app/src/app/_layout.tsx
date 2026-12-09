import {
  Onest_400Regular,
  Onest_600SemiBold,
  Onest_700Bold,
  Onest_800ExtraBold,
  useFonts
} from "@expo-google-fonts/onest"
import { SplashScreen, Stack } from "expo-router"
import Head from "expo-router/head"
import { useEffect, useState } from "react"

import { canChangeServer } from "../api/client"
import { ServerProvider, useServer, useSession } from "../api/server"
import { restoreLanguage } from "../i18n"
import { font, useColors } from "../lib/theme"

void SplashScreen.preventAutoHideAsync()

export const unstable_settings = { anchor: "index" }

function Navigation() {
  const colors = useColors()
  const server = useServer()
  const [fontsLoaded] = useFonts({
    Onest_400Regular,
    Onest_600SemiBold,
    Onest_700Bold,
    Onest_800ExtraBold
  })
  const [languageRestored, setLanguageRestored] = useState(false)
  const { data: session, isPending } = useSession()
  const [sessionLoaded, setSessionLoaded] = useState(false)
  if (!sessionLoaded && !isPending) setSessionLoaded(true)
  const ready = fontsLoaded && languageRestored && server.ready && sessionLoaded

  useEffect(() => {
    void restoreLanguage().finally(() => setLanguageRestored(true))
  }, [])

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])

  if (!ready) return null
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.surface },
        headerShadowVisible: false,
        headerTintColor: colors.secondary,
        headerTitleStyle: { fontFamily: font.bold, color: colors.text },
        contentStyle: { backgroundColor: colors.page }
      }}
    >
      <Stack.Protected guard={!!session} redirectTo="/sign-in">
        <Stack.Screen name="index" />
        <Stack.Screen name="workflows/[id]" options={{ headerShown: true }} />
        <Stack.Screen name="runs/[id]" options={{ headerShown: true }} />
        <Stack.Screen name="settings" options={{ headerShown: true }} />
      </Stack.Protected>
      <Stack.Protected guard={!session} redirectTo="/">
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="sign-up" />
      </Stack.Protected>
      <Stack.Protected guard={canChangeServer}>
        <Stack.Screen name="server" options={{ headerShown: true }} />
      </Stack.Protected>
    </Stack>
  )
}

export default function Layout() {
  return (
    <>
      <Head>
        <link
          rel="icon"
          href="/favicon.png"
          media="(prefers-color-scheme: light)"
        />
        <link
          rel="icon"
          href="/favicon-dark.png"
          media="(prefers-color-scheme: dark)"
        />
      </Head>
      <ServerProvider>
        <Navigation />
      </ServerProvider>
    </>
  )
}
