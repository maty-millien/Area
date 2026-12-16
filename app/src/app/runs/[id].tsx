import { useLocalSearchParams, useRouter } from "expo-router"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import type { Api } from "../../api/client"
import { useRequest } from "../../api/use-request"
import { toCatalog } from "../../builder/catalog"
import { Button } from "../../components/button"
import { Heading } from "../../components/heading"
import { PageHeader } from "../../components/page-header"
import { RunFailure } from "../../components/run-failure"
import { RunMeta } from "../../components/run-header"
import { useRunText } from "../../components/run-text"
import { RunTimeline } from "../../components/run-timeline"
import { Screen } from "../../components/screen"
import { Loading, RequestFailure } from "../../components/status"
import { ui, useColors } from "../../lib/theme"

const settle = <T,>(request: Promise<{ data: T | null }>) =>
  request.then(
    result => result.data,
    () => null
  )

export default function RunDetail() {
  const colors = useColors()
  const { t } = useTranslation()
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()

  const load = useCallback(
    async (api: Api) => {
      const run = await api.api.runs({ id }).get()
      if (run.error) return { data: null, error: run.error }
      const [workflow, about] = await Promise.all([
        settle(api.api.workflows({ id: run.data.workflowId }).get()),
        settle(api["about.json"].get())
      ])
      return {
        data: {
          run: run.data,
          workflow,
          catalog: about ? toCatalog(about) : null
        },
        error: null
      }
    },
    [id]
  )
  const request = useRequest(load)
  const data = request.data
  const graph = data?.workflow?.graph ?? null
  const text = useRunText(data?.catalog ?? null, graph)
  const title = data?.workflow?.name ?? t("run.title")

  return (
    <Screen title={title} scroll>
      {request.error ? (
        <RequestFailure error={request.error} onRetry={request.refetch} />
      ) : null}
      {request.loading && !data ? <Loading /> : null}
      {data ? (
        <View style={styles.content}>
          <View style={styles.header}>
            <PageHeader
              title={title}
              subtitle={data.workflow ? undefined : t("run.deletedWorkflow")}
              actions={
                data.workflow ? (
                  <Button
                    variant="secondary"
                    label={t("run.viewWorkflow")}
                    onPress={() =>
                      router.navigate({
                        pathname: "/workflows/[id]",
                        params: { id: data.run.workflowId }
                      })
                    }
                  />
                ) : null
              }
            />
            <RunMeta run={data.run} />
          </View>
          {data.run.failure ? (
            <RunFailure
              failure={data.run.failure}
              workflowId={data.run.workflowId}
              editable={data.workflow !== null}
              text={text}
            />
          ) : null}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Heading level={2}>{t("run.steps")}</Heading>
            {data.run.steps.length === 0 && !graph ? (
              <Text style={[ui.body, { color: colors.muted }]}>
                {t("run.noSteps")}
              </Text>
            ) : (
              <RunTimeline run={data.run} graph={graph} text={text} />
            )}
          </View>
        </View>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { gap: 18 },
  header: { gap: 4, zIndex: 1 },
  card: { borderRadius: 18, padding: 20, gap: 18 }
})
