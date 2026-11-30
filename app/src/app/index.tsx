import { useEffect, useState } from "react"
import { FlatList, StyleSheet, Text } from "react-native"
import { api } from "../api/client"

type About = NonNullable<
  Awaited<ReturnType<(typeof api)["about.json"]["get"]>>["data"]
>

export default function Home() {
  const [services, setServices] = useState<About["server"]["services"]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api["about.json"].get().then(({ data, error }) => {
      if (data) setServices(data.server.services)
      else
        setError(
          error?.status
            ? `Server answered ${error.status}`
            : "Server unreachable",
        )
    })
  }, [])

  if (error) return <Text style={styles.message}>{error}</Text>
  return (
    <FlatList
      data={services}
      keyExtractor={service => service.id}
      renderItem={({ item }) => (
        <Text style={styles.message}>
          {item.name}: {item.actions.length} actions, {item.reactions.length}{" "}
          reactions
        </Text>
      )}
    />
  )
}

const styles = StyleSheet.create({ message: { padding: 16, fontSize: 16 } })
