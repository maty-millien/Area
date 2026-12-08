import { useEffect, useState } from "react"
import { FlatList, StyleSheet, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { api, auth } from "../api/client"
import { Button } from "../components/button"
import { Logo } from "../components/logo"
import { ui, useColors } from "../lib/theme"

type About = NonNullable<
  Awaited<ReturnType<(typeof api)["about.json"]["get"]>>["data"]
>

export default function Home() {
  const colors = useColors()
  const { data: session } = auth.useSession()
  const [services, setServices] = useState<About["server"]["services"]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void api["about.json"].get().then(({ data, error: failure }) => {
      if (data) setServices(data.server.services)
      else
        setError(
          failure?.status
            ? `Server answered ${failure.status}`
            : "Server unreachable"
        )
    })
  }, [])

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.bar}>
        <Logo />
        <View style={styles.account}>
          <Text style={[ui.body, { color: colors.muted }]} numberOfLines={1}>
            {session?.user.email}
          </Text>
          <Button
            variant="ghost"
            label="Sign out"
            onPress={() => void auth.signOut()}
          />
        </View>
      </View>
      {error ? (
        <Text style={[ui.body, styles.row, { color: colors.errorFg }]}>
          {error}
        </Text>
      ) : (
        <FlatList
          data={services}
          keyExtractor={service => service.id}
          renderItem={({ item }) => (
            <Text style={[ui.body, styles.row, { color: colors.text }]}>
              {item.name}: {item.actions.length} actions,{" "}
              {item.reactions.length} reactions
            </Text>
          )}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    padding: 18
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1
  },
  row: { paddingHorizontal: 18, paddingVertical: 8 }
})
