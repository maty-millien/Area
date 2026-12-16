import { Stack, useRouter } from "expo-router"
import Head from "expo-router/head"
import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { ScrollView, StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import type { Api } from "../../api/client"
import { useRequest } from "../../api/use-request"
import { toCatalog } from "../../builder/catalog"
import { emptyDraft, fromWorkflow } from "../../builder/graph"
import { Announcer } from "../announcer"
import { Loading, RequestFailure } from "../status"
import { Builder } from "./builder"

// Loads what the builder needs, the catalog from GET /about.json and, to edit,
// the workflow, then hands them to it. Web only: the routes that render this
// screen are not registered on mobile (see app/_layout.tsx). The builder lays
// out its own page, so its action bar stays in place while the flow scrolls.
export function BuilderScreen({
  workflowId,
  created = false
}: {
  workflowId?: string
  created?: boolean
}) {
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
    <SafeAreaView edges={["left", "right"]} style={styles.screen}>
      <Stack.Screen options={{ title }} />
      <Head>
        <title>{t("app.pageTitle", { title })}</title>
      </Head>
      {request.data ? (
        <View role="main" style={styles.screen}>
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
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View role="main" style={styles.status}>
            {request.error ? (
              <RequestFailure error={request.error} onRetry={request.refetch} />
            ) : null}
            {request.loading ? <Loading /> : null}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  status: {
    width: "100%",
    maxWidth: 1156,
    alignSelf: "center",
    padding: 18,
    paddingTop: 24,
    gap: 14
  }
})
