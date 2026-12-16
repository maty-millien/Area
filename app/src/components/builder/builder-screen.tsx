import { useRouter } from "expo-router"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text } from "react-native"

import type { Api } from "../../api/client"
import { useRequest } from "../../api/use-request"
import { toCatalog } from "../../builder/catalog"
import { emptyDraft, fromWorkflow } from "../../builder/graph"
import { ui, useColors } from "../../lib/theme"
import { Announcer } from "../announcer"
import { Heading } from "../heading"
import { Screen } from "../screen"
import { Loading, RequestFailure } from "../status"
import { Builder } from "./builder"

// Loads what the builder needs, the catalog from GET /about.json and, to edit,
// the workflow, then hands them to it. Web only: the routes that render this
// screen are not registered on mobile (see app/_layout.tsx).
export function BuilderScreen({
  workflowId,
  created = false
}: {
  workflowId?: string
  created?: boolean
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const router = useRouter()

  const load = useCallback(
    async (api: Api) => {
      const [about, workflow] = await Promise.all([
        api["about.json"].get(),
        workflowId ? api.api.workflows({ id: workflowId }).get() : null
      ])
      if (about.error) return { data: null, error: about.error }
      if (workflow?.error) return { data: null, error: workflow.error }
      return {
        data: { about: about.data, workflow: workflow?.data ?? null },
        error: null
      }
    },
    [workflowId]
  )
  const request = useRequest(load)
  const name = request.data?.workflow?.name
  const title = name ? t("builder.editTitle", { name }) : t("builder.newTitle")

  return (
    <Screen title={title} wide scroll>
      <Heading>{title}</Heading>
      <Text style={[ui.body, styles.intro, { color: colors.muted }]}>
        {t("builder.intro")}
      </Text>
      {request.error ? (
        <RequestFailure error={request.error} onRetry={request.refetch} />
      ) : null}
      {request.loading && !request.data ? <Loading /> : null}
      {request.data ? (
        <Announcer>
          <Builder
            key={workflowId ?? "new"}
            catalog={toCatalog(request.data.about)}
            initial={
              request.data.workflow
                ? fromWorkflow(request.data.workflow)
                : emptyDraft()
            }
            workflowId={workflowId}
            created={created}
            onCreated={id =>
              router.replace({
                pathname: "/workflows/[id]/edit",
                params: { id, created: "1" }
              })
            }
          />
        </Announcer>
      ) : null}
    </Screen>
  )
}

const styles = StyleSheet.create({
  intro: { maxWidth: 720 }
})
