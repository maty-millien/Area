import {
  Onest_400Regular,
  Onest_600SemiBold,
  Onest_700Bold,
  Onest_800ExtraBold,
  useFonts
} from "@expo-google-fonts/onest"
import { SplashScreen, Stack } from "expo-router"
import Head from "expo-router/head"
import { useEffect } from "react"

import { auth } from "../api/client"
import { useColors } from "../lib/theme"

void SplashScreen.preventAutoHideAsync()

export default function Layout() {
  const colors = useColors()
  const [fontsLoaded] = useFonts({
    Onest_400Regular,
    Onest_600SemiBold,
    Onest_700Bold,
    Onest_800ExtraBold
  })
  const { data: session, isPending, isRefetching } = auth.useSession()
  const ready = fontsLoaded && (!isPending || isRefetching)

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])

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
      {ready ? (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.page }
          }}
        >
          <Stack.Protected guard={!!session}>
            <Stack.Screen name="index" options={{ title: "AREA" }} />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="sign-in" options={{ title: "Sign in" }} />
            <Stack.Screen
              name="sign-up"
              options={{ title: "Create an account" }}
            />
          </Stack.Protected>
        </Stack>
      ) : null}
    </>
  )
}
