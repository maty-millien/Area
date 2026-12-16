import { useState } from "react"
import { useTranslation } from "react-i18next"
import { FlatList, StyleSheet, Text, View } from "react-native"

import type { Api } from "../api/client"
import { useApi } from "../api/server"
import { useRequest } from "../api/use-request"
import { Button } from "../components/button"
import { Heading } from "../components/heading"
import { Screen } from "../components/screen"
import { Loading, RequestFailure } from "../components/status"
import { formatDateTime } from "../lib/format"
import { type RequestError, toRequestError } from "../lib/request-error"
import { ui, useColors } from "../lib/theme"

const load = (client: Api) => client.api.inbox.get()

export default function Inbox() {
  const { t, i18n } = useTranslation()
  const colors = useColors()
  const api = useApi()
  const items = useRequest(load)
  const [pending, setPending] = useState<string | null>(null)
  const [failure, setFailure] = useState<RequestError | null>(null)
  const dismiss = async (id: string) => {
    setPending(id)
    setFailure(null)
    try {
      const { error } = await api.api.inbox({ id }).delete()
      if (error) setFailure(toRequestError(error))
      else items.setData(list => list.filter(item => item.id !== id))
    } catch {
      setFailure({ kind: "unreachable" })
    } finally {
      setPending(null)
    }
  }
  const refresh = () => {
    setFailure(null)
    items.refetch()
  }
  const error = failure ?? items.error
  const title = t("inbox.title")
  return (
    <Screen title={title}>
      <View style={styles.heading}>
        <Heading>{title}</Heading>
        <Button
          label={t("common.refresh")}
          variant="secondary"
          onPress={refresh}
          busy={items.loading}
        />
      </View>
      {error ? <RequestFailure error={error} onRetry={refresh} /> : null}
      {items.loading && !items.data ? <Loading /> : null}
      {items.data ? (
        <FlatList
          data={items.data}
          keyExtractor={item => item.id}
          refreshing={items.loading}
          onRefresh={refresh}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("inbox.empty")}
            </Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text style={[ui.body, { color: colors.text }]}>
                {item.message}
              </Text>
              <View style={styles.heading}>
                <Text style={[ui.label, { color: colors.muted }]}>
                  {formatDateTime(item.createdAt, i18n.language)}
                </Text>
                <Button
                  variant={item.task ? "primary" : "secondary"}
                  label={item.task ? t("inbox.done") : t("inbox.dismiss")}
                  onPress={() => void dismiss(item.id)}
                  disabled={pending !== null}
                  busy={pending === item.id}
                />
              </View>
            </View>
          )}
        />
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  list: { gap: 12 },
  card: { padding: 18, gap: 10, borderRadius: 18 }
})
