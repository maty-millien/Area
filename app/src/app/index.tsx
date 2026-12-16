import { useRouter } from "expo-router"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, View } from "react-native"
import AddIcon from "rn-remixicon/add-line"
import FlowIcon from "rn-remixicon/flashlight-line"

import type { Api } from "../api/client"
import type { Workflow } from "../api/types"
import { useRequest } from "../api/use-request"
import { toCatalog } from "../builder/catalog"
import { Alert } from "../components/alert"
import { Button } from "../components/button"
import { EmptyState } from "../components/empty-state"
import { useNarrow } from "../components/nav-sections"
import { PageHeader } from "../components/page-header"
import { Screen } from "../components/screen"
import { Loading, RequestFailure } from "../components/status"
import { WorkflowCard } from "../components/workflow-card"
import { useWorkflowText } from "../components/workflow-text"
import { useWorkflowToggle } from "../components/workflow-toggle"
import { useColors } from "../lib/theme"

const loadWorkflows = (client: Api) => client.api.workflows.get()
const loadAbout = (client: Api) => client["about.json"].get()

const web = Platform.OS === "web"

const pairs = <T,>(items: readonly T[]) =>
  Array.from({ length: Math.ceil(items.length / 2) }, (_, index) =>
    items.slice(index * 2, index * 2 + 2)
  )

export default function Home() {
  const { t } = useTranslation()
  const colors = useColors()
  const router = useRouter()
  const narrow = useNarrow()
  const workflows = useRequest(loadWorkflows)
  const about = useRequest(loadAbout)
  const catalog = about.data ? toCatalog(about.data) : null
  const text = useWorkflowText(catalog)
  const { toggle, failure } = useWorkflowToggle((id, enabled) =>
    workflows.setData(list =>
      list.map(workflow =>
        workflow.id === id ? { ...workflow, enabled } : workflow
      )
    )
  )

  const list = workflows.data
  const title = t("workflows.title")
  const create = () => router.navigate("/workflows/new")
  const rows: (readonly Workflow[])[] = list
    ? narrow
      ? list.map(workflow => [workflow])
      : pairs(list)
    : []

  return (
    <Screen
      title={title}
      scroll
      refresh={{ refreshing: workflows.loading, onRefresh: workflows.refetch }}
    >
      <PageHeader
        title={title}
        subtitle={
          list && list.length > 0
            ? t("workflows.summary", {
                count: list.filter(workflow => workflow.enabled).length,
                total: list.length
              })
            : undefined
        }
        actions={
          web && list && list.length > 0 ? (
            <Button
              label={t("builder.newWorkflow")}
              leadingIcon={
                <AddIcon
                  width={18}
                  height={18}
                  fill={colors.onAccent}
                  aria-hidden
                />
              }
              onPress={create}
            />
          ) : null
        }
      />
      {failure ? (
        <Alert tone="error" title={failure.title}>
          {failure.reason}
        </Alert>
      ) : null}
      {workflows.error ? (
        <RequestFailure error={workflows.error} onRetry={workflows.refetch} />
      ) : null}
      {workflows.loading && !list ? <Loading /> : null}
      {list && list.length === 0 ? (
        <EmptyState
          icon={FlowIcon}
          title={t("workflows.emptyTitle")}
          body={web ? t("workflows.emptyBody") : t("workflows.emptyBodyMobile")}
        >
          {web ? (
            <Button label={t("workflows.fromTemplate")} onPress={create} />
          ) : null}
        </EmptyState>
      ) : null}
      {list && list.length > 0 ? (
        <View role="list" style={styles.list}>
          {rows.map(row => (
            <View key={row[0]?.id} role="presentation" style={styles.row}>
              {row.map(workflow => (
                <WorkflowCard
                  key={workflow.id}
                  workflow={workflow}
                  summary={text.triggerSummary(workflow.graph.trigger)}
                  onToggle={enabled => void toggle(workflow, enabled)}
                />
              ))}
              {row.length === 1 && !narrow ? (
                <View style={styles.spacer} />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  list: { gap: 14 },
  row: { flexDirection: "row", gap: 14 },
  spacer: { flex: 1 }
})
