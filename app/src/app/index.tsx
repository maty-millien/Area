import Head from "expo-router/head"
import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { FlatList, StyleSheet, Text, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import type { Api } from "../api/client"
import { useApi } from "../api/server"
import type { Workflow } from "../api/types"
import { useRequest } from "../api/use-request"
import { Alert } from "../components/alert"
import { Button } from "../components/button"
import { Divider } from "../components/divider"
import { Heading } from "../components/heading"
import { Logo } from "../components/logo"
import { RowLink } from "../components/row-link"
import {
  Loading,
  RequestFailure,
  useRequestErrorMessage
} from "../components/status"
import { TextLink } from "../components/text-link"
import { Toggle } from "../components/toggle"
import { toRequestError } from "../lib/request-error"
import { ui, useColors } from "../lib/theme"

const loadWorkflows = (api: Api) => api.api.workflows.get()

type ToggleFailure = { name: string; reason: string }

export default function Home() {
  const colors = useColors()
  const { t } = useTranslation()
  const api = useApi()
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
    <SafeAreaView style={styles.screen}>
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      <View style={[styles.bar, { backgroundColor: colors.surface }]}>
        <Logo />
        <TextLink href="/settings" label={t("settings.title")} />
      </View>
      <View role="main" style={styles.main}>
        <View style={styles.heading}>
          <Heading>{title}</Heading>
          <Button
            variant="secondary"
            label={t("common.refresh")}
            busy={workflows.loading}
            onPress={workflows.refetch}
          />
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
                  <RowLink
                    href={`/workflows/${item.id}`}
                    label={t("workflows.openRuns", { name: item.name, state })}
                    style={styles.link}
                  >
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
      </View>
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
    paddingHorizontal: 18,
    paddingVertical: 12
  },
  main: {
    flex: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 18,
    gap: 14
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14
  },
  list: { flexGrow: 0 },
  card: { borderRadius: 18, padding: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  link: { flex: 1, paddingHorizontal: 8, paddingVertical: 6 }
})
