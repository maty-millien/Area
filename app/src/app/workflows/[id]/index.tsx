import { useLocalSearchParams, useRouter } from "expo-router"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { FlatList, Platform, StyleSheet, Text, View } from "react-native"

import type { Api } from "../../../api/client"
import { useRequest } from "../../../api/use-request"
import { Button } from "../../../components/button"
import { Divider } from "../../../components/divider"
import { Heading } from "../../../components/heading"
import { RowLink } from "../../../components/row-link"
import { Screen } from "../../../components/screen"
import { Loading, RequestFailure } from "../../../components/status"
import { StatusBadge } from "../../../components/status-badge"
import { formatDateTime, formatDuration } from "../../../lib/format"
import { ui, useColors } from "../../../lib/theme"

export default function WorkflowRuns() {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()

  const load = useCallback(
    async (api: Api) => {
      const [workflow, runs] = await Promise.all([
        api.api.workflows({ id }).get(),
        api.api.workflows({ id }).runs.get()
      ])
      if (workflow.error) return { data: null, error: workflow.error }
      if (runs.error) return { data: null, error: runs.error }
      return { data: { workflow: workflow.data, runs: runs.data }, error: null }
    },
    [id]
  )
  const request = useRequest(load)
  const name = request.data?.workflow.name

  return (
    <Screen title={name ?? t("runs.title")}>
      <View style={styles.heading}>
        <Heading level={2}>
          {name ? t("runs.heading", { name }) : t("runs.title")}
        </Heading>
        <View style={styles.actions}>
          {Platform.OS === "web" && name ? (
            <Button
              variant="secondary"
              label={t("builder.edit")}
              accessibleLabel={t("builder.editNamed", { name })}
              onPress={() =>
                router.navigate({
                  pathname: "/workflows/[id]/edit",
                  params: { id }
                })
              }
            />
          ) : null}
          <Button
            variant="secondary"
            label={t("common.refresh")}
            busy={request.loading}
            onPress={request.refetch}
          />
        </View>
      </View>
      {request.error ? (
        <RequestFailure error={request.error} onRetry={request.refetch} />
      ) : null}
      {request.loading && !request.data ? <Loading /> : null}
      {request.data ? (
        <FlatList
          role="list"
          data={request.data.runs}
          keyExtractor={run => run.id}
          refreshing={request.loading}
          onRefresh={request.refetch}
          style={styles.list}
          contentContainerStyle={[
            styles.card,
            { backgroundColor: colors.surface }
          ]}
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("runs.empty")}
            </Text>
          }
          renderItem={({ item }) => {
            const date = formatDateTime(item.startedAt, i18n.language)
            return (
              <View role="listitem">
                <RowLink href={`/runs/${item.id}`} style={styles.row}>
                  <StatusBadge status={item.status} />
                  <Text style={[ui.body, { color: colors.text }]}>
                    {t("runs.started", { date })}
                  </Text>
                  {item.finishedAt ? (
                    <Text
                      style={[ui.body, styles.number, { color: colors.muted }]}
                    >
                      {t("runs.duration", {
                        duration: formatDuration(
                          item.startedAt,
                          item.finishedAt,
                          i18n.language
                        )
                      })}
                    </Text>
                  ) : null}
                </RowLink>
              </View>
            )
          }}
        />
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14
  },
  actions: { flexDirection: "row", gap: 8 },
  list: { flexGrow: 0 },
  card: { borderRadius: 18, padding: 18 },
  row: { gap: 6, paddingHorizontal: 8, paddingVertical: 10 },
  number: { fontVariant: ["tabular-nums"] }
})
