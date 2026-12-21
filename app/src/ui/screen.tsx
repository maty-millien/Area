import { Stack } from "expo-router"
import { Head } from "expo-router/head"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { useNarrow, useTabBar } from "@/src/features/nav/sections"
import { useColors } from "@/src/lib/theme"

export function Screen({
  title,
  refresh,
  children
}: {
  title: string
  refresh?: { refreshing: boolean; onRefresh: () => void }
  children: ReactNode
}) {
  const { t } = useTranslation()
  const colors = useColors()
  const narrow = useNarrow()
  const tabBar = useTabBar()
  return (
    <SafeAreaView
      edges={tabBar ? ["left", "right"] : ["left", "right", "bottom"]}
      style={styles.screen}
    >
      <Stack.Screen options={{ title }} />
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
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
        <View role="main" style={[styles.main, narrow && styles.narrow]}>
          {children}
        </View>
      </ScrollView>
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
  scroll: { flexGrow: 1 }
})
