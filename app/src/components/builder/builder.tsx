import { useRouter } from "expo-router"
import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native"

import { useApi } from "../../api/server"
import type { Catalog } from "../../builder/catalog"
import { checkDraft } from "../../builder/check"
import { fromServer, type Issue } from "../../builder/errors"
import {
  addCondition,
  addReaction,
  canMove,
  type Draft,
  type ListName,
  locate,
  moveReaction,
  removeCondition,
  removeReaction
} from "../../builder/graph"
import { neighbourAfterRemoval, placeOf } from "../../builder/places"
import type { Focusable } from "../../lib/listbox"
import { type RequestError, toRequestError } from "../../lib/request-error"
import { Alert } from "../alert"
import { useAnnounce } from "../announcer"
import { RequestFailure } from "../status"
import { ActionBar, NameInput, type SaveStatus } from "./action-bar"
import { ConditionSection } from "./condition-section"
import {
  Builder as BuilderContext,
  type BuilderActions,
  focusKeys,
  nodeOfKey
} from "./context"
import { IssueSummary, uniqueIssues } from "./issue-summary"
import { StepList } from "./step-list"
import { Templates } from "./templates"
import { useBuilderText } from "./text"

const wideBar = 768

// The builder edits a local draft and sends it whole on save, as the server
// stores it: one atomic write. Problems are shown after the first save
// attempt, then follow each edit, so fixing a field clears its message.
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
  const [savedDraft, setSavedDraft] = useState(() => JSON.stringify(initial))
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
    () => JSON.stringify(draft) !== savedDraft,
    [draft, savedDraft]
  )
  const gallery =
    !workflowId &&
    !started &&
    !draft.trigger.type &&
    draft.steps.length === 0 &&
    !draft.condition

  const elements = useRef(new Map<string, Focusable>())
  const pendingFocus = useRef<string | null>(null)
  const register = (key: string) => (element: Focusable | null) => {
    if (element) elements.current.set(key, element)
    else elements.current.delete(key)
  }

  // Focus moves after the render that shows the change, once the element
  // it goes to exists.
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
    // A server answer is about the draft it was sent; any edit outdates it.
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
      // The pressed button keeps focus, unless it can't move further that
      // way: then the other one, which still can.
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
      // The summary already shows on a second attempt, and nothing renders
      // again, so focus goes to it now.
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
      if (workflowId) {
        setSavedDraft(JSON.stringify(draft))
        announce(t("builder.saved"))
      } else onCreated(response.data.id)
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
