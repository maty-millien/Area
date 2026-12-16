import {
  Onest_400Regular,
  Onest_600SemiBold,
  Onest_700Bold,
  Onest_800ExtraBold,
  useFonts
} from "@expo-google-fonts/onest"
import {
  DarkTheme,
  DefaultTheme,
  type NativeStackHeaderProps,
  SplashScreen,
  Stack,
  ThemeProvider
} from "expo-router"
import Head from "expo-router/head"
import { useEffect, useState } from "react"
import { Platform, StyleSheet, useColorScheme, View } from "react-native"

import { canChangeServer } from "../api/client"
import { ServerProvider, useServer } from "../api/server"
import { useSession } from "../api/session"
import { NavBar } from "../components/nav-bar"
import { InboxCountProvider } from "../components/nav-inbox"
import { useNarrow } from "../components/nav-sections"
import { NavTabs } from "../components/nav-tabs"
import { restoreLanguage } from "../i18n"
import { useColors } from "../lib/theme"

void SplashScreen.preventAutoHideAsync()

export const unstable_settings = { anchor: "index" }

const renderNavbar = (props: NativeStackHeaderProps) => <NavBar {...props} />

function Navigation() {
  const colors = useColors()
  const baseTheme = useColorScheme() === "dark" ? DarkTheme : DefaultTheme
  const [fontsLoaded] = useFonts({
    Onest_400Regular,
    Onest_600SemiBold,
    Onest_700Bold,
    Onest_800ExtraBold
  })
  const [languageRestored, setLanguageRestored] = useState(false)
  const server = useServer()
  const { data: session, isPending } = useSession()
  const [sessionLoaded, setSessionLoaded] = useState(false)
  const narrow = useNarrow()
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
    <ThemeProvider
      value={{
        ...baseTheme,
        colors: { ...baseTheme.colors, background: colors.page }
      }}
    >
      <InboxCountProvider signedIn={!!session}>
        <View style={styles.app}>
          <Stack
            screenOptions={{
              header: renderNavbar,
              contentStyle: { backgroundColor: colors.page }
            }}
          >
            <Stack.Protected guard={!!session} redirectTo="sign-in">
              <Stack.Screen name="index" />
              <Stack.Screen name="inbox" />
              <Stack.Screen name="workflows/[id]/index" />
              <Stack.Screen name="runs/[id]" />
              <Stack.Screen name="settings" />
              {/* The builder is web only, as the subject asks: on mobile these
              routes don't exist and a link to them lands on the list. */}
              <Stack.Protected guard={Platform.OS === "web"} redirectTo="index">
                <Stack.Screen name="workflows/new" />
                <Stack.Screen name="workflows/[id]/edit" />
              </Stack.Protected>
            </Stack.Protected>
            <Stack.Protected guard={!session} redirectTo="index">
              <Stack.Screen name="sign-in" />
              <Stack.Screen name="sign-up" />
            </Stack.Protected>
            <Stack.Protected guard={canChangeServer}>
              <Stack.Screen name="server" />
            </Stack.Protected>
          </Stack>
          {session && narrow ? <NavTabs /> : null}
        </View>
      </InboxCountProvider>
    </ThemeProvider>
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

const styles = StyleSheet.create({
  app: { flex: 1 }
})
