import type { ListName } from "@shared/graph"
import { useRouter } from "expo-router"
import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native"

import { useApi } from "@/src/api/server"
import { type RequestError, toRequestError } from "@/src/api/types"
import {
  ActionBar,
  NameInput,
  type SaveStatus
} from "@/src/features/builder/action-bar"
import type { Catalog } from "@/src/features/builder/catalog"
import { checkDraft } from "@/src/features/builder/check"
import { ConditionSection } from "@/src/features/builder/condition-section"
import {
  Builder as BuilderContext,
  type BuilderActions,
  focusKeys,
  nodeOfKey
} from "@/src/features/builder/context"
import { fromServer, type Issue } from "@/src/features/builder/errors"
import {
  addCondition,
  addReaction,
  canMove,
  type Draft,
  locate,
  moveReaction,
  removeCondition,
  removeReaction
} from "@/src/features/builder/graph"
import {
  IssueSummary,
  uniqueIssues
} from "@/src/features/builder/issue-summary"
import { useLeaveGuard } from "@/src/features/builder/leave-guard"
import type { Focusable } from "@/src/features/builder/listbox-model"
import { neighbourAfterRemoval, placeOf } from "@/src/features/builder/places"
import { StepList } from "@/src/features/builder/step-list"
import { Templates } from "@/src/features/builder/template-picker"
import { useBuilderText } from "@/src/features/builder/text"
import { Alert } from "@/src/ui/alert"
import { useAnnounce } from "@/src/ui/announcer"
import { RequestFailure } from "@/src/ui/status"

const wideBar = 768

export function Builder({
  catalog,
  initial,
  workflowId,
  created = false,
  onCreated
}: {
  catalog: Catalog
  initial: Draft
  workflowId?: string
  created?: boolean
  onCreated: (id: string) => void
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const { width } = useWindowDimensions()
  const text = useBuilderText(catalog)
  const announce = useAnnounce()
  const api = useApi()
  const [draft, setDraftState] = useState(initial)
  const [savedDraft, setSavedDraft] = useState(initial)
  const [attempted, setAttempted] = useState(false)
  const [serverIssues, setServerIssues] = useState<Issue[]>([])
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<RequestError | null>(null)
  const [notice, setNotice] = useState(created)
  const [open, setOpen] = useState<string | null>(workflowId ? null : "trigger")
  const [started, setStarted] = useState(false)
  const [, rerender] = useState(0)
  const checked = useMemo(() => checkDraft(draft, catalog), [draft, catalog])
  const issues = attempted ? [...checked.issues, ...serverIssues] : serverIssues
  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedDraft),
    [draft, savedDraft]
  )
  const { allowLeaving, dialog } = useLeaveGuard(dirty, () => {
    setDraftState(savedDraft)
    setAttempted(false)
    setServerIssues([])
  })
  const gallery =
    !workflowId &&
    !started &&
    !draft.trigger.type &&
    draft.steps.length === 0 &&
    !draft.condition

  const elements = useRef(new Map<string, Focusable>())
  const pendingFocus = useRef<string | null>(created ? focusKeys.save : null)
  const register = (key: string) => (element: Focusable | null) => {
    if (element) elements.current.set(key, element)
    else elements.current.delete(key)
  }

  const focusSoon = (key: string) => {
    pendingFocus.current = key
    const node = nodeOfKey(key)
    if (node && !elements.current.has(key)) setOpen(node)
  }
  const focus = (key: string, reveal = false) => {
    const element = elements.current.get(key)
    if (element && !reveal) {
      element.focus()
      return
    }
    pendingFocus.current = key
    const node = nodeOfKey(key)
    if (node) setOpen(node)
    rerender(count => count + 1)
  }

  useEffect(() => {
    const key = pendingFocus.current
    if (!key) return
    pendingFocus.current = null
    elements.current.get(key)?.focus()
  })

  const setDraft: BuilderActions["setDraft"] = (
    next,
    focusKey,
    announcement
  ) => {
    if (next === draft) return
    if (focusKey) focusSoon(focusKey)
    if (gallery) setOpen(null)
    setDraftState(next)
    setServerIssues([])
    setNotice(false)
    if (announcement) announce(announcement)
  }

  const nameAt = (state: Draft, nodeId: string) => text.nodeName(state, nodeId)

  const actions: BuilderActions = {
    setDraft,
    add: (list: ListName, index = Infinity) => {
      const added = addReaction(draft, { list, index }, "")
      if (!added) return
      setDraft(
        added.draft,
        focusKeys.type(added.id),
        t("builder.announce.added", { step: nameAt(added.draft, added.id) })
      )
    },
    remove: nodeId => {
      const place = locate(draft, nodeId)
      if (!place) return
      const neighbour = neighbourAfterRemoval(draft, nodeId)
      setDraft(
        removeReaction(draft, nodeId),
        neighbour ? focusKeys.type(neighbour) : focusKeys.add(place.list),
        t("builder.announce.removed", { step: nameAt(draft, nodeId) })
      )
    },
    move: (nodeId, offset) => {
      const next = moveReaction(draft, nodeId, offset)
      const place = placeOf(next, nodeId)
      if (next === draft || place?.kind !== "step") return
      setDraft(
        next,
        focusKeys.move(
          nodeId,
          canMove(next, nodeId, offset) ? offset : offset === 1 ? -1 : 1
        ),
        t("builder.announce.moved", {
          position: place.number,
          total: place.total
        })
      )
    },
    addCondition: () =>
      setDraft(
        addCondition(draft),
        focusKeys.field("condition", "left"),
        t("builder.announce.conditionAdded")
      ),
    removeCondition: () =>
      setDraft(
        removeCondition(draft),
        focusKeys.addCondition,
        t("builder.announce.conditionRemoved")
      )
  }

  const save = async () => {
    setAttempted(true)
    setFailure(null)
    setNotice(false)
    if (checked.issues.length > 0) {
      if (attempted) focus(focusKeys.summary)
      else pendingFocus.current = focusKeys.summary
      return
    }
    setSaving(true)
    const body = { name: checked.name, graph: checked.graph }
    try {
      const response = workflowId
        ? await api.api.workflows({ id: workflowId }).put(body)
        : await api.api.workflows.post(body)
      if (response.error) {
        const refused =
          response.error.status === 422
            ? fromServer(response.error.value)
            : null
        if (refused && refused.length > 0) {
          pendingFocus.current = focusKeys.summary
          setServerIssues(refused)
        } else setFailure(toRequestError(response.error))
        return
      }
      setSavedDraft(draft)
      if (workflowId) announce(t("builder.saved"))
      else {
        allowLeaving()
        onCreated(response.data.id)
      }
    } catch {
      setFailure({ kind: "unreachable" })
    } finally {
      setSaving(false)
    }
  }

  const cancel = () => {
    if (router.canGoBack()) router.back()
    else if (workflowId)
      router.replace({
        pathname: "/workflows/[id]",
        params: { id: workflowId }
      })
    else router.replace("/")
  }

  const problems = uniqueIssues(issues).length
  const status: SaveStatus = saving
    ? { kind: "saving" }
    : problems > 0
      ? { kind: "issues", count: problems }
      : failure
        ? { kind: "failed" }
        : !workflowId
          ? { kind: "draft" }
          : dirty
            ? { kind: "unsaved" }
            : { kind: "saved" }

  const wide = width >= wideBar
  const bar = (placement: "top" | "bottom") => (
    <ActionBar
      placement={placement}
      isNew={!workflowId}
      status={status}
      dirty={dirty}
      saving={saving}
      onSave={() => void save()}
      onCancel={cancel}
    />
  )

  return (
    <BuilderContext
      value={{
        draft,
        catalog,
        text,
        issues,
        register,
        focus,
        open,
        toggle: nodeId =>
          setOpen(current => (current === nodeId ? null : nodeId)),
        actions
      }}
    >
      <View style={styles.page}>
        {wide ? bar("top") : null}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            {wide ? null : <NameInput large isNew={!workflowId} />}
            {notice ? (
              <Alert tone="success" title={t("builder.created")}>
                {t("builder.createdBody")}
              </Alert>
            ) : null}
            <IssueSummary issues={issues} />
            {failure ? (
              <RequestFailure error={failure} onRetry={() => void save()} />
            ) : null}
            {gallery ? (
              <Templates
                onBlank={() => {
                  setStarted(true)
                  setOpen("trigger")
                  pendingFocus.current = focusKeys.type("trigger")
                }}
              />
            ) : (
              <View style={styles.flow}>
                <View style={styles.chain}>
                  <StepList list="steps" />
                </View>
                <ConditionSection />
              </View>
            )}
          </View>
        </ScrollView>
        {wide ? null : bar("bottom")}
        {dialog}
      </View>
    </BuilderContext>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  content: {
    width: "100%",
    maxWidth: 1156,
    alignSelf: "center",
    padding: 18,
    paddingTop: 24,
    paddingBottom: 64,
    gap: 18
  },
  flow: { width: "100%" },
  chain: { width: "100%", maxWidth: 720, alignSelf: "center" }
})
