import { Stack } from "expo-router"
import Head from "expo-router/head"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { useColors } from "../lib/theme"
import { useNarrow, useTabBar } from "./nav-sections"

export function Screen({
  title,
  wide = false,
  scroll = false,
  refresh,
  children
}: {
  title: string
  // The builder needs room for the two branches of a condition side by side.
  wide?: boolean
  // For a screen taller than the window that has no list of its own to
  // scroll, like the builder.
  scroll?: boolean
  refresh?: { refreshing: boolean; onRefresh: () => void }
  children: ReactNode
}) {
  const { t } = useTranslation()
  const colors = useColors()
  const narrow = useNarrow()
  const tabBar = useTabBar()
  const main = (
    <View
      role="main"
      style={[styles.main, narrow && styles.narrow, wide && styles.wide]}
    >
      {children}
    </View>
  )
  return (
    <SafeAreaView
      edges={tabBar ? ["left", "right"] : ["left", "right", "bottom"]}
      style={styles.screen}
    >
      <Stack.Screen options={{ title }} />
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            refresh ? (
              <RefreshControl
                refreshing={refresh.refreshing}
                onRefresh={refresh.onRefresh}
                colors={[colors.accent]}
                tintColor={colors.accent}
              />
            ) : undefined
          }
        >
          {main}
        </ScrollView>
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
    maxWidth: 960,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 40,
    gap: 16
  },
  narrow: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24 },
  wide: { maxWidth: 1200 },
  scroll: { flexGrow: 1 }
})
