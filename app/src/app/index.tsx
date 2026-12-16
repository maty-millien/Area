import { useRouter } from "expo-router"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { FlatList, Platform, StyleSheet, Text, View } from "react-native"

import type { Api } from "../api/client"
import { useApi } from "../api/server"
import type { Workflow } from "../api/types"
import { useRequest } from "../api/use-request"
import { Alert } from "../components/alert"
import { Button } from "../components/button"
import { Divider } from "../components/divider"
import { Heading } from "../components/heading"
import { RowLink } from "../components/row-link"
import { Screen } from "../components/screen"
import {
  Loading,
  RequestFailure,
  useRequestErrorMessage
} from "../components/status"
import { Toggle } from "../components/toggle"
import { toRequestError } from "../lib/request-error"
import { ui, useColors } from "../lib/theme"

const loadWorkflows = (client: Api) => client.api.workflows.get()

type ToggleFailure = { name: string; reason: string }

export default function Home() {
  const colors = useColors()
  const { t } = useTranslation()
  const api = useApi()
  const router = useRouter()
  const errorMessage = useRequestErrorMessage()
  const workflows = useRequest(loadWorkflows)
  const pending = useRef(new Set<string>())
  const [toggleFailure, setToggleFailure] = useState<ToggleFailure | null>(null)

  const setEnabled = (id: string, enabled: boolean) =>
    workflows.setData(list =>
      list.map(workflow =>
        workflow.id === id ? { ...workflow, enabled } : workflow
      )
    )

  const toggle = async (workflow: Workflow, enabled: boolean) => {
    if (pending.current.has(workflow.id)) return
    pending.current.add(workflow.id)
    setToggleFailure(null)
    setEnabled(workflow.id, enabled)
    const { error } = await api.api
      .workflows({ id: workflow.id })
      .patch({ enabled })
    if (error) {
      setEnabled(workflow.id, !enabled)
      setToggleFailure({
        name: workflow.name,
        reason: errorMessage(toRequestError(error))
      })
    }
    pending.current.delete(workflow.id)
  }

  const title = t("workflows.title")

  return (
    <Screen title={title}>
      <View style={styles.heading}>
        <Heading>{title}</Heading>
        <Button
          variant="secondary"
          label={t("inbox.title")}
          onPress={() => router.navigate("/inbox")}
        />
        {Platform.OS === "web" ? (
          <Button
            label={t("builder.newWorkflow")}
            onPress={() => router.navigate("/workflows/new")}
          />
        ) : null}
      </View>
      {toggleFailure ? (
        <Alert
          tone="error"
          title={t("workflows.toggleFailed", { name: toggleFailure.name })}
        >
          {toggleFailure.reason}
        </Alert>
      ) : null}
      {workflows.error ? (
        <RequestFailure error={workflows.error} onRetry={workflows.refetch} />
      ) : null}
      {workflows.loading && !workflows.data ? <Loading /> : null}
      {workflows.data ? (
        <FlatList
          role="list"
          data={workflows.data}
          keyExtractor={workflow => workflow.id}
          refreshing={workflows.loading}
          onRefresh={workflows.refetch}
          style={styles.list}
          contentContainerStyle={[
            styles.card,
            { backgroundColor: colors.surface }
          ]}
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("workflows.empty")}
            </Text>
          }
          renderItem={({ item }) => {
            const state = t(
              item.enabled ? "workflows.enabled" : "workflows.disabled"
            )
            return (
              <View role="listitem" style={styles.row}>
                <RowLink href={`/workflows/${item.id}`} style={styles.link}>
                  <Text style={[ui.label, { color: colors.text }]}>
                    {item.name}
                  </Text>
                  <Text style={[ui.body, { color: colors.muted }]}>
                    {state}
                  </Text>
                </RowLink>
                <Toggle
                  label={t("workflows.toggle", { name: item.name })}
                  value={item.enabled}
                  onChange={enabled => void toggle(item, enabled)}
                />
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
    flexWrap: "wrap",
    gap: 14
  },
  list: { flexGrow: 0 },
  card: { borderRadius: 18, padding: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  link: { flex: 1, paddingHorizontal: 8, paddingVertical: 6 }
})
