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
  ThemeProvider,
  useRouter
} from "expo-router"
import Head from "expo-router/head"
import { getHeaderTitle, Header } from "expo-router/react-navigation"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Platform, useColorScheme, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import SettingsIcon from "rn-remixicon/settings-3-line"

import { canChangeServer } from "../api/client"
import { ServerProvider, useServer } from "../api/server"
import { useSession } from "../api/session"
import { Button } from "../components/button"
import { Logo } from "../components/logo"
import { restoreLanguage } from "../i18n"
import { font, useColors } from "../lib/theme"

void SplashScreen.preventAutoHideAsync()

export const unstable_settings = { anchor: "index" }

function SettingsButton() {
  const { t } = useTranslation()
  const router = useRouter()

  return (
    <Button
      variant="secondary"
      label={t("settings.title")}
      icon={SettingsIcon}
      onPress={() => router.navigate("/settings")}
    />
  )
}

const renderLogo = () => <Logo />
const renderSettings = () => <SettingsButton />
const renderNavbar = (props: NativeStackHeaderProps) => <Navbar {...props} />

function Navbar({ back, options, route }: NativeStackHeaderProps) {
  const colors = useColors()
  const { top } = useSafeAreaInsets()
  const home = route.name === "index"
  const branded = home || route.name === "sign-in" || route.name === "sign-up"

  return (
    <View role="banner">
      <Header
        title={getHeaderTitle(options, route.name)}
        back={branded ? undefined : back}
        headerTitle={branded ? renderLogo : undefined}
        headerTitleAlign={branded ? "left" : undefined}
        headerTitleStyle={{ fontFamily: font.bold, color: colors.text }}
        headerTintColor={colors.secondary}
        headerStyle={{ height: 60 + top, backgroundColor: colors.surface }}
        headerStatusBarHeight={top}
        headerShadowVisible={false}
        headerRightContainerStyle={{ paddingEnd: 18 }}
        headerRight={home ? renderSettings : undefined}
      />
    </View>
  )
}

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
      <Stack
        screenOptions={{
          header: renderNavbar,
          contentStyle: { backgroundColor: colors.page }
        }}
      >
        <Stack.Protected guard={!!session} redirectTo="/sign-in">
          <Stack.Screen name="index" />
          <Stack.Screen name="inbox" />
          <Stack.Screen name="workflows/[id]/index" />
          <Stack.Screen name="runs/[id]" />
          <Stack.Screen name="settings" />
          {/* The builder is web only, as the subject asks: on mobile these
              routes don't exist and a link to them lands on the list. */}
          <Stack.Protected guard={Platform.OS === "web"} redirectTo="/">
            <Stack.Screen name="workflows/new" />
            <Stack.Screen name="workflows/[id]/edit" />
          </Stack.Protected>
        </Stack.Protected>
        <Stack.Protected guard={!session} redirectTo="/">
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
        </Stack.Protected>
        <Stack.Protected guard={canChangeServer}>
          <Stack.Screen name="server" />
        </Stack.Protected>
      </Stack>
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
