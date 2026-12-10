import { Stack } from "expo-router"
import Head from "expo-router/head"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

export function Screen({
  title,
  children
}: {
  title: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <SafeAreaView edges={["left", "right", "bottom"]} style={styles.screen}>
      <Stack.Screen options={{ title }} />
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      <View role="main" style={styles.main}>
        {children}
      </View>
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
  }
})
