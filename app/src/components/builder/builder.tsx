import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, View } from "react-native"

import { useApi } from "../../api/server"
import type { Catalog } from "../../builder/catalog"
import { checkDraft } from "../../builder/check"
import { fromServer, type Issue, issuesAt } from "../../builder/errors"
import {
  addCondition,
  addReaction,
  canMove,
  type Draft,
  type ListName,
  locate,
  moveReaction,
  removeCondition,
  removeReaction,
  setName
} from "../../builder/graph"
import { neighbourAfterRemoval, placeOf } from "../../builder/places"
import { type RequestError, toRequestError } from "../../lib/request-error"
import { Alert } from "../alert"
import { useAnnounce } from "../announcer"
import { Button } from "../button"
import { Field } from "../field"
import type { Focusable } from "../select"
import { RequestFailure } from "../status"
import { ConditionSection } from "./condition-section"
import {
  Builder as BuilderContext,
  type BuilderActions,
  focusKeys
} from "./context"
import { IssueSummary } from "./issue-summary"
import { StepList } from "./step-list"
import { Templates } from "./templates"
import { useBuilderText } from "./text"

type Notice = "created" | "saved" | null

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
  const text = useBuilderText(catalog)
  const announce = useAnnounce()
  const api = useApi()
  const [draft, setDraftState] = useState(initial)
  const [attempted, setAttempted] = useState(false)
  const [serverIssues, setServerIssues] = useState<Issue[]>([])
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<RequestError | null>(null)
  const [notice, setNotice] = useState<Notice>(created ? "created" : null)
  const checked = useMemo(() => checkDraft(draft, catalog), [draft, catalog])
  const issues = attempted ? [...checked.issues, ...serverIssues] : serverIssues

  const elements = useRef(new Map<string, Focusable>())
  const pendingFocus = useRef<string | null>(null)
  const register = (key: string) => (element: Focusable | null) => {
    if (element) elements.current.set(key, element)
    else elements.current.delete(key)
  }
  const focus = (key: string) => elements.current.get(key)?.focus()

  // Focus moves after the render that shows the change, once the element
  // it goes to exists.
  useEffect(() => {
    const key = pendingFocus.current
    if (!key) return
    pendingFocus.current = null
    focus(key)
  })

  const setDraft: BuilderActions["setDraft"] = (
    next,
    focusKey,
    announcement
  ) => {
    if (next === draft) return
    if (focusKey) pendingFocus.current = focusKey
    setDraftState(next)
    // A server answer is about the draft it was sent; any edit outdates it.
    setServerIssues([])
    setNotice(null)
    if (announcement) announce(announcement)
  }

  const nameAt = (state: Draft, nodeId: string) => text.nodeName(state, nodeId)

  const actions: BuilderActions = {
    setDraft,
    add: (list: ListName) => {
      const added = addReaction(draft, { list, index: Infinity }, "")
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
    setNotice(null)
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
        setNotice("saved")
        announce(t("builder.saved"))
      } else onCreated(response.data.id)
    } catch {
      setFailure({ kind: "unreachable" })
    } finally {
      setSaving(false)
    }
  }

  const [nameIssue] = issuesAt(issues, null, "name")

  return (
    <BuilderContext
      value={{ draft, catalog, text, issues, register, focus, actions }}
    >
      <View style={styles.builder}>
        {notice ? (
          <Alert
            tone="success"
            title={t(
              notice === "created" ? "builder.created" : "builder.saved"
            )}
          >
            {notice === "created" ? t("builder.createdBody") : undefined}
          </Alert>
        ) : null}
        <IssueSummary issues={issues} />
        {!workflowId &&
        !draft.name &&
        !draft.trigger.type &&
        !draft.steps.length &&
        !draft.condition ? (
          <Templates />
        ) : null}
        <Field
          ref={register(focusKeys.name)}
          label={t("builder.name")}
          value={draft.name}
          error={nameIssue ? text.issueMessage(nameIssue) : undefined}
          onChangeText={name => setDraft(setName(draft, name))}
        />
        <StepList list="steps" />
        <ConditionSection />
        {failure ? (
          <RequestFailure error={failure} onRetry={() => void save()} />
        ) : null}
        <View style={styles.start}>
          <Button
            label={t("builder.save")}
            busy={saving}
            onPress={() => void save()}
          />
        </View>
      </View>
    </BuilderContext>
  )
}

const styles = StyleSheet.create({
  builder: { gap: 18 },
  start: { alignItems: "flex-start" }
})
