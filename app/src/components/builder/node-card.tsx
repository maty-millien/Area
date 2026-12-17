import { type ComponentRef, useEffect, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"
import AddIcon from "rn-remixicon/add-line"
import ArrowDownIcon from "rn-remixicon/arrow-down-line"
import ChevronIcon from "rn-remixicon/arrow-down-s-line"
import ArrowUpIcon from "rn-remixicon/arrow-up-line"
import DeleteIcon from "rn-remixicon/delete-bin-line"
import WarningIcon from "rn-remixicon/error-warning-line"

import { findType, type NodeKind } from "../../builder/catalog"
import { fieldsReferencing } from "../../builder/check"
import { issuesAt, issuesOfNode } from "../../builder/errors"
import {
  canMove,
  type Params,
  setReactionParam,
  setReactionType,
  setTrigger,
  setTriggerParam
} from "../../builder/graph"
import { typeGroups } from "../../builder/picker"
import { fieldsOf } from "../../builder/schema-form"
import { serviceOf } from "../../lib/services"
import { font, ui, useColors, useKeyboardFocus } from "../../lib/theme"
import { Button } from "../button"
import { Listbox } from "../listbox"
import { ServiceIcon } from "../service-icon"
import { focusKeys, useBuilder } from "./context"
import { ParamField } from "./param-field"

declare module "react-native" {
  interface ViewProps {
    "aria-level"?: number
  }
}

function Header({
  nodeId,
  kind,
  type,
  params,
  level,
  bodyId,
  expanded
}: {
  nodeId: string
  kind: NodeKind
  type: string
  params: Params
  level: 2 | 3
  bodyId: string
  expanded: boolean
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, catalog, text, issues, register, toggle } = useBuilder()
  const { focused, ...focusEvents } = useKeyboardFocus()
  const entry = findType(catalog, kind, type)
  const summary = text.summary(draft, kind, type, params)
  const problems = issuesOfNode(issues, nodeId).length > 0

  return (
    <View role="heading" aria-level={level}>
      <Pressable
        ref={expanded ? undefined : register(focusKeys.type(nodeId))}
        role="button"
        aria-expanded={expanded}
        aria-controls={expanded ? bodyId : undefined}
        onPress={() => toggle(nodeId)}
        {...focusEvents}
        style={[
          styles.header,
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: -2,
            outlineColor: colors.secondary
          }
        ]}
      >
        {entry ? (
          <ServiceIcon service={serviceOf(type)} size={40} />
        ) : (
          <View
            aria-hidden
            style={[styles.empty, { backgroundColor: colors.subtle }]}
          >
            <AddIcon width={22} height={22} fill={colors.muted} />
          </View>
        )}
        <View style={styles.titles}>
          <Text style={[ui.hint, { color: colors.muted }]}>
            {text.nodeName(draft, nodeId)}
          </Text>
          <Text
            numberOfLines={2}
            style={[
              styles.title,
              { color: entry ? colors.text : colors.muted }
            ]}
          >
            {entry
              ? text.typeLabel(kind, type)
              : t(
                  kind === "action"
                    ? "builder.chooseAction"
                    : "builder.chooseReaction"
                )}
          </Text>
          {!expanded && summary ? (
            <Text
              numberOfLines={1}
              style={[ui.body, styles.summary, { color: colors.muted }]}
            >
              {summary}
            </Text>
          ) : null}
        </View>
        {problems ? (
          <View style={[styles.marker, { backgroundColor: colors.errorBg }]}>
            <WarningIcon
              width={14}
              height={14}
              fill={colors.errorFg}
              aria-hidden
            />
            <Text style={[ui.hint, { color: colors.errorFg }]}>
              {t("builder.needsFix")}
            </Text>
          </View>
        ) : null}
        <ChevronIcon
          width={22}
          height={22}
          fill={colors.muted}
          aria-hidden
          style={expanded ? styles.flipped : undefined}
        />
      </Pressable>
    </View>
  )
}

// One step of the workflow: the trigger, or a reaction in the steps or in a
// branch. Collapsed, it reads as one line, its type and what it is set to;
// open, it shows the type picker and the form. Its position names it ("Step
// 2"), and the ids other steps use in references stay out of sight.
export function NodeCard({
  nodeId,
  kind,
  type,
  params,
  level
}: {
  nodeId: string
  kind: NodeKind
  type: string
  params: Params
  level: 2 | 3
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, catalog, text, issues, register, focus, open, actions } =
    useBuilder()
  const bodyId = useId()
  const pickerId = useId()
  const expanded = open === nodeId
  const [picking, setPicking] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const cancel = useRef<ComponentRef<typeof Pressable>>(null)
  // The warning takes focus once, when it opens, on the safe choice.
  useEffect(() => {
    if (confirming) cancel.current?.focus()
  }, [confirming])
  const entry = findType(catalog, kind, type)
  const name = text.nodeName(draft, nodeId)
  const [typeIssue] = issuesAt(issues, nodeId, null)
  const isTrigger = kind === "action"
  const fields = entry ? fieldsOf(entry.type.parameters) : []
  const showPicker = !entry || picking

  const chooseType = (next: string) => {
    const chosen = findType(catalog, kind, next)
    const [first] = chosen ? fieldsOf(chosen.type.parameters) : []
    const key = first
      ? focusKeys.field(nodeId, first.name)
      : focusKeys.type(nodeId)
    const updated = isTrigger
      ? setTrigger(draft, next)
      : setReactionType(draft, nodeId, next)
    setPicking(false)
    if (updated === draft) focus(key, true)
    else actions.setDraft(updated, key)
  }
  const setParam = (field: string, value: string) =>
    actions.setDraft(
      isTrigger
        ? setTriggerParam(draft, field, value)
        : setReactionParam(draft, nodeId, field, value)
    )

  const users = isTrigger ? [] : fieldsReferencing(draft, nodeId)
  const askRemove = () => {
    if (users.length === 0) {
      actions.remove(nodeId)
      return
    }
    setConfirming(true)
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Header
        nodeId={nodeId}
        kind={kind}
        type={type}
        params={params}
        level={level}
        bodyId={bodyId}
        expanded={expanded}
      />
      {expanded ? (
        <View id={bodyId} style={styles.body}>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          {showPicker ? (
            <View style={styles.picker}>
              <Text style={[ui.label, { color: colors.text }]}>
                {t(
                  isTrigger ? "builder.triggerType" : "builder.chooseReaction"
                )}
              </Text>
              <Listbox
                ref={register(focusKeys.type(nodeId))}
                id={pickerId}
                label={t(
                  isTrigger ? "builder.triggerType" : "builder.chooseReaction"
                )}
                groups={typeGroups(catalog, kind, text.labels)}
                selected={type || null}
                onSelect={chooseType}
                onDismiss={
                  entry
                    ? () => {
                        setPicking(false)
                        focus(focusKeys.type(nodeId), true)
                      }
                    : undefined
                }
                autoFocus={false}
                layout="grid"
              />
              {typeIssue ? (
                <Text style={[ui.hint, { color: colors.errorFg }]}>
                  {text.issueMessage(typeIssue)}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.about}>
              <Text style={[ui.body, styles.grow, { color: colors.muted }]}>
                {text.labels.description(entry.type)}
              </Text>
              <Button
                ref={register(focusKeys.type(nodeId))}
                variant="secondary"
                label={t("auth.changeServer")}
                accessibleLabel={t("builder.changeType", { step: name })}
                onPress={() => {
                  setPicking(true)
                  focus(focusKeys.type(nodeId), true)
                }}
              />
            </View>
          )}

          {entry && !picking
            ? fields.map(spec => (
                <ParamField
                  key={spec.name}
                  nodeId={nodeId}
                  field={spec.name}
                  label={text.labels.param(entry.type, spec.name)}
                  hint={
                    text.labels.hint(entry.type, spec.name) ??
                    (spec.format === "uri" || spec.format === "date-time"
                      ? t(`builder.formats.${spec.format}`)
                      : undefined)
                  }
                  kind={spec.kind}
                  acceptsReferences={spec.acceptsReferences}
                  multiline={
                    spec.acceptsReferences && (spec.maxLength ?? 0) >= 500
                  }
                  target={
                    isTrigger
                      ? { kind: "trigger" }
                      : { kind: "node", id: nodeId }
                  }
                  value={params[spec.name] ?? ""}
                  onChange={value => setParam(spec.name, value)}
                />
              ))
            : null}
          {entry && !picking && fields.length === 0 ? (
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("builder.noParameters")}
            </Text>
          ) : null}

          {confirming ? (
            <View
              role="alert"
              style={[styles.confirm, { backgroundColor: colors.errorBg }]}
            >
              <Text style={[ui.body, { color: colors.text }]}>
                {t("builder.removeWarning", {
                  count: users.length,
                  step: name
                })}
              </Text>
              <View style={styles.actions}>
                <Button
                  variant="secondary"
                  label={t("builder.removeAnyway")}
                  onPress={() => actions.remove(nodeId)}
                />
                <Button
                  ref={cancel}
                  variant="ghost"
                  label={t("builder.cancel")}
                  onPress={() => {
                    setConfirming(false)
                    focus(focusKeys.remove(nodeId))
                  }}
                />
              </View>
            </View>
          ) : null}

          {isTrigger ? null : (
            <View style={styles.footer}>
              <View style={styles.row}>
                {([-1, 1] as const).map(offset => (
                  <Button
                    key={offset}
                    ref={register(focusKeys.move(nodeId, offset))}
                    variant="ghost"
                    icon={offset === -1 ? ArrowUpIcon : ArrowDownIcon}
                    label={t(
                      offset === -1 ? "builder.moveUp" : "builder.moveDown",
                      { step: name }
                    )}
                    disabled={!canMove(draft, nodeId, offset)}
                    onPress={() => actions.move(nodeId, offset)}
                  />
                ))}
              </View>
              <Button
                ref={register(focusKeys.remove(nodeId))}
                variant="ghost"
                icon={DeleteIcon}
                label={t("builder.remove", { step: name })}
                onPress={askRemove}
              />
            </View>
          )}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, width: "100%" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 18,
    borderRadius: 18
  },
  empty: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center"
  },
  titles: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  summary: { marginTop: 1 },
  marker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8
  },
  flipped: { transform: [{ rotate: "180deg" }] },
  body: { paddingHorizontal: 18, paddingBottom: 18, gap: 14 },
  divider: { height: 1, marginBottom: 4 },
  picker: { gap: 8 },
  about: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12
  },
  grow: { flex: 1, minWidth: 200 },
  confirm: { borderRadius: 12, padding: 14, gap: 12 },
  row: { flexDirection: "row", gap: 2, flexWrap: "wrap" },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: -10,
    marginBottom: -10
  }
})
