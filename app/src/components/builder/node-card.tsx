import { type ComponentRef, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { type Pressable, StyleSheet, Text, View } from "react-native"
import ArrowDownIcon from "rn-remixicon/arrow-down-line"
import ArrowUpIcon from "rn-remixicon/arrow-up-line"
import DeleteIcon from "rn-remixicon/delete-bin-line"

import { findType, type NodeKind } from "../../builder/catalog"
import { fieldsReferencing } from "../../builder/check"
import { issuesAt } from "../../builder/errors"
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
import { ui, useColors } from "../../lib/theme"
import { Button } from "../button"
import { Heading } from "../heading"
import { Select } from "../select"
import { focusKeys, useBuilder } from "./context"
import { ParamField } from "./param-field"

// One step of the workflow: the trigger, or a reaction in the steps or in a
// branch. Its heading names it by position ("Step 2 · Post a message"), and
// the id other steps use in references is shown under it, since positions
// change when steps move and ids don't.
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
  const { draft, catalog, text, issues, register, focus, actions } =
    useBuilder()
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

  const setType = (next: string) =>
    actions.setDraft(
      isTrigger ? setTrigger(draft, next) : setReactionType(draft, nodeId, next)
    )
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
      <View style={styles.header}>
        <View style={styles.title}>
          <Heading level={level}>
            {t("builder.stepTitle", {
              step: name,
              type: text.typeLabel(kind, type)
            })}
          </Heading>
          <Text style={[ui.hint, { color: colors.muted }]}>
            {t("builder.referencedAs", { id: nodeId })}
          </Text>
        </View>
        {isTrigger ? null : (
          <View style={styles.tools}>
            {([-1, 1] as const).map(offset => (
              <Button
                key={offset}
                ref={register(focusKeys.move(nodeId, offset))}
                variant="ghost"
                icon={offset === -1 ? ArrowUpIcon : ArrowDownIcon}
                label={t(
                  offset === -1 ? "builder.moveUp" : "builder.moveDown",
                  {
                    step: name
                  }
                )}
                disabled={!canMove(draft, nodeId, offset)}
                onPress={() => actions.move(nodeId, offset)}
              />
            ))}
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

      {confirming ? (
        <View
          role="alert"
          style={[styles.confirm, { backgroundColor: colors.errorBg }]}
        >
          <Text style={[ui.body, { color: colors.text }]}>
            {t("builder.removeWarning", { count: users.length, step: name })}
          </Text>
          <View style={styles.row}>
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

      <Select
        ref={register(focusKeys.type(nodeId))}
        label={t(isTrigger ? "builder.triggerType" : "builder.reactionType")}
        placeholder={t(
          isTrigger ? "builder.chooseAction" : "builder.chooseReaction"
        )}
        value={type || null}
        groups={typeGroups(catalog, kind, text.labels)}
        onChange={setType}
        error={typeIssue ? text.issueMessage(typeIssue) : undefined}
      />

      {entry ? (
        <>
          <Text style={[ui.body, { color: colors.muted }]}>
            {text.labels.description(entry.type)}
          </Text>
          {fieldsOf(entry.type.parameters).map(spec => (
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
              target={
                isTrigger ? { kind: "trigger" } : { kind: "node", id: nodeId }
              }
              value={params[spec.name] ?? ""}
              onChange={value => setParam(spec.name, value)}
            />
          ))}
          {fieldsOf(entry.type.parameters).length === 0 ? (
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("builder.noParameters")}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 18, gap: 14 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1, gap: 6 },
  tools: { flexDirection: "row", gap: 2 },
  confirm: { borderRadius: 12, padding: 14, gap: 12 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" }
})
