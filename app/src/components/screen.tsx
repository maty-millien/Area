import { Stack } from "expo-router"
import Head from "expo-router/head"
import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, View } from "react-native"

export function Screen({
  title,
  children
}: {
  title: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <>
      <Stack.Screen options={{ title }} />
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      <View role="main" style={styles.main}>
        {children}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  main: {
    flex: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 18,
    gap: 14
  }
})
