import { useLocalSearchParams, useRouter } from "expo-router"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, Text, View } from "react-native"
import EditIcon from "rn-remixicon/pencil-line"

import type { Api } from "../../../api/client"
import type { Run, Workflow } from "../../../api/types"
import { useRequest } from "../../../api/use-request"
import { type Catalog, toCatalog } from "../../../builder/catalog"
import { Alert } from "../../../components/alert"
import { Button } from "../../../components/button"
import { Heading } from "../../../components/heading"
import { PageHeader } from "../../../components/page-header"
import { Screen } from "../../../components/screen"
import { Loading, RequestFailure } from "../../../components/status"
import { Toggle } from "../../../components/toggle"
import { WorkflowDiagram } from "../../../components/workflow-diagram"
import { WorkflowRuns } from "../../../components/workflow-runs"
import { useWorkflowText } from "../../../components/workflow-text"
import { useWorkflowToggle } from "../../../components/workflow-toggle"
import { ui, useColors } from "../../../lib/theme"

type Detail = { workflow: Workflow; runs: Run[]; catalog: Catalog }

export default function WorkflowDetail() {
  const colors = useColors()
  const { t } = useTranslation()
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()

  const load = useCallback(
    async (api: Api) => {
      const [workflow, runs, about] = await Promise.all([
        api.api.workflows({ id }).get(),
        api.api.workflows({ id }).runs.get(),
        api["about.json"].get()
      ])
      if (workflow.error) return { data: null, error: workflow.error }
      if (runs.error) return { data: null, error: runs.error }
      if (about.error) return { data: null, error: about.error }
      return {
        data: {
          workflow: workflow.data,
          runs: runs.data,
          catalog: toCatalog(about.data)
        },
        error: null
      }
    },
    [id]
  )
  const request = useRequest<Detail>(load)
  const text = useWorkflowText(request.data?.catalog ?? null)
  const { toggle, failure } = useWorkflowToggle((_, enabled) =>
    request.setData(data => ({
      ...data,
      workflow: { ...data.workflow, enabled }
    }))
  )
  const workflow = request.data?.workflow

  return (
    <Screen
      title={workflow?.name ?? t("runs.title")}
      scroll
      refresh={{ refreshing: request.loading, onRefresh: request.refetch }}
    >
      {request.error ? (
        <RequestFailure error={request.error} onRetry={request.refetch} />
      ) : null}
      {request.loading && !request.data ? <Loading /> : null}
      {request.data && workflow ? (
        <>
          <PageHeader
            title={workflow.name}
            subtitle={text.triggerSummary(workflow.graph.trigger) ?? undefined}
            actions={
              <>
                <View style={styles.status}>
                  <Text aria-hidden style={[ui.label, { color: colors.muted }]}>
                    {t(
                      workflow.enabled
                        ? "workflows.detail.on"
                        : "workflows.detail.off"
                    )}
                  </Text>
                  <Toggle
                    label={t("workflows.toggle", { name: workflow.name })}
                    value={workflow.enabled}
                    onChange={enabled => void toggle(workflow, enabled)}
                  />
                </View>
                {Platform.OS === "web" ? (
                  <Button
                    label={t("builder.edit")}
                    accessibleLabel={t("builder.editNamed", {
                      name: workflow.name
                    })}
                    leadingIcon={
                      <EditIcon
                        width={18}
                        height={18}
                        fill={colors.onAccent}
                        aria-hidden
                      />
                    }
                    onPress={() =>
                      router.navigate({
                        pathname: "/workflows/[id]/edit",
                        params: { id }
                      })
                    }
                  />
                ) : null}
              </>
            }
          />
          {failure ? (
            <Alert tone="error" title={failure.title}>
              {failure.reason}
            </Alert>
          ) : null}
          <View style={styles.section}>
            <Heading level={2}>{t("workflows.detail.flow")}</Heading>
            <WorkflowDiagram graph={workflow.graph} text={text} />
          </View>
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Heading level={2}>{t("runs.title")}</Heading>
              <Button
                variant="ghost"
                label={t("common.refresh")}
                busy={request.loading}
                onPress={request.refetch}
              />
            </View>
            <WorkflowRuns runs={request.data.runs} enabled={workflow.enabled} />
          </View>
        </>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 4,
    minHeight: 38
  },
  section: { gap: 12, marginTop: 8 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  }
})
