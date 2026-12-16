import { Stack } from "expo-router"
import Head from "expo-router/head"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { ScrollView, StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

export function Screen({
  title,
  wide = false,
  scroll = false,
  children
}: {
  title: string
  // The builder needs room for the two branches of a condition side by side.
  wide?: boolean
  // For a screen taller than the window that has no list of its own to
  // scroll, like the builder.
  scroll?: boolean
  children: ReactNode
}) {
  const { t } = useTranslation()
  const main = (
    <View role="main" style={[styles.main, wide && styles.wide]}>
      {children}
    </View>
  )
  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
      <Stack.Screen options={{ title }} />
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll}>{main}</ScrollView>
      ) : (
        main
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  main: {
    flex: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 18,
    paddingTop: 64,
    gap: 14
  },
  wide: { maxWidth: 1120 },
  scroll: { flexGrow: 1 }
})
