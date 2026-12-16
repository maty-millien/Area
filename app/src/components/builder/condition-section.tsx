import { type ComponentRef, useEffect, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from "react-native"
import CheckIcon from "rn-remixicon/check-line"
import CloseIcon from "rn-remixicon/close-line"
import DeleteIcon from "rn-remixicon/delete-bin-line"
import BranchIcon from "rn-remixicon/git-branch-line"

import type { Operator } from "../../api/types"
import { issuesAt } from "../../builder/errors"
import { setCondition } from "../../builder/graph"
import { branchSize } from "../../builder/places"
import { scopeOf } from "../../builder/scope"
import { singleReference } from "../../builder/summary"
import { font, ui, useColors } from "../../lib/theme"
import { Button } from "../button"
import { Field } from "../field"
import { Segmented } from "../segmented"
import { Select } from "../select"
import { Line } from "./connector"
import { focusKeys, useBuilder } from "./context"
import { ParamField } from "./param-field"
import { StepList } from "./step-list"

const operators: readonly Operator[] = ["equals", "contains"]

const sideBySide = 900

function Fork({ side }: { side: "left" | "right" }) {
  const colors = useColors()
  return (
    <View aria-hidden style={styles.fork}>
      <View
        style={[
          styles.forkBar,
          side === "left" ? styles.forkLeft : styles.forkRight,
          { backgroundColor: colors.border }
        ]}
      />
      <View style={[styles.forkDrop, { backgroundColor: colors.border }]} />
    </View>
  )
}

function Branch({
  list,
  fork
}: {
  list: "ifTrue" | "ifFalse"
  fork: "left" | "right" | "line" | "gap"
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const id = useId()
  const yes = list === "ifTrue"
  const Icon = yes ? CheckIcon : CloseIcon
  return (
    <View
      role="group"
      aria-labelledby={id}
      style={[
        styles.branch,
        (fork === "line" || fork === "gap") && styles.stackedBranch
      ]}
    >
      {fork === "left" || fork === "right" ? <Fork side={fork} /> : null}
      {fork === "line" ? <Line /> : null}
      {fork === "gap" ? <View style={styles.spacer} /> : null}
      <View
        style={[
          styles.badge,
          { backgroundColor: yes ? colors.successBg : colors.subtle }
        ]}
      >
        <Icon
          width={16}
          height={16}
          fill={yes ? colors.successFg : colors.muted}
          aria-hidden
        />
        <Text
          id={id}
          role="heading"
          aria-level={2}
          style={[ui.label, { color: yes ? colors.successFg : colors.text }]}
        >
          {t(`builder.branches.${list}`)}
        </Text>
      </View>
      <StepList list={list} />
    </View>
  )
}

// The optional condition, always after the steps: the draft has one slot for
// it, so the builder offers "Add a condition" only while it is empty, and a
// branch has no such button. A nested condition or merging branches can't be
// built, not just refused. It reads as a sentence, "If [value] [equals]
// [text]", and its two branches fork from it.
export function ConditionSection() {
  const colors = useColors()
  const { t } = useTranslation()
  const { width } = useWindowDimensions()
  const { draft, catalog, text, issues, register, focus, actions } =
    useBuilder()
  const [confirming, setConfirming] = useState(false)
  const cancel = useRef<ComponentRef<typeof Pressable>>(null)
  useEffect(() => {
    if (confirming) cancel.current?.focus()
  }, [confirming])

  const { condition } = draft
  if (!condition) return null

  const wide = width >= sideBySide
  const steps = branchSize(draft)
  const [leftIssue] = issuesAt(issues, "condition", "left")
  const [rightIssue] = issuesAt(issues, "condition", "right")
  const groups = text
    .scopeGroups(draft, scopeOf(draft, catalog, { kind: "condition" }) ?? [])
    .filter(group => group.options.length > 0)
  const values = groups.flatMap(group =>
    group.options.map(option => option.value)
  )
  const reference = singleReference(condition.left)
  const picked =
    condition.left.trim() === "" ||
    (reference !== null && values.includes(reference.raw))
  const leftName = reference
    ? text.referenceName(draft, reference.node, reference.key)
    : null
  const sentence =
    condition.left.trim() === ""
      ? null
      : t("builder.conditionSentence", {
          left: leftName ?? text.readable(draft, condition.left),
          operator: t(`builder.operators.${condition.operator}`),
          right: condition.right
        })

  return (
    <View style={styles.section}>
      <View style={styles.center}>
        <Line />
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <View
              aria-hidden
              style={[styles.tile, { backgroundColor: colors.subtle }]}
            >
              <BranchIcon width={22} height={22} fill={colors.text} />
            </View>
            <View style={styles.titles}>
              <Text
                role="heading"
                aria-level={2}
                style={[ui.hint, { color: colors.muted }]}
              >
                {t("builder.condition")}
              </Text>
              <Text
                style={[
                  styles.title,
                  { color: sentence ? colors.text : colors.muted }
                ]}
              >
                {sentence ?? t("builder.chooseValue")}
              </Text>
            </View>
            <Button
              ref={register(focusKeys.removeCondition)}
              variant="ghost"
              icon={DeleteIcon}
              label={t("builder.removeCondition")}
              onPress={() =>
                steps === 0 ? actions.removeCondition() : setConfirming(true)
              }
            />
          </View>

          {confirming ? (
            <View
              role="alert"
              style={[styles.confirm, { backgroundColor: colors.errorBg }]}
            >
              <Text style={[ui.body, { color: colors.text }]}>
                {t("builder.removeConditionWarning", { count: steps })}
              </Text>
              <View style={styles.actions}>
                <Button
                  variant="secondary"
                  label={t("builder.removeAnyway")}
                  onPress={actions.removeCondition}
                />
                <Button
                  ref={cancel}
                  variant="ghost"
                  label={t("builder.cancel")}
                  onPress={() => {
                    setConfirming(false)
                    focus(focusKeys.removeCondition)
                  }}
                />
              </View>
            </View>
          ) : null}

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={[styles.sentence, !wide && styles.stacked]}>
            {wide ? (
              <Text aria-hidden style={[styles.word, { color: colors.text }]}>
                {t("builder.conditionIf")}
              </Text>
            ) : null}
            <View style={[styles.cell, wide && styles.left]}>
              {picked ? (
                <>
                  <Select
                    ref={register(focusKeys.field("condition", "left"))}
                    label={t("builder.left")}
                    placeholder={t("builder.chooseValue")}
                    value={condition.left.trim() || null}
                    valueLabel={leftName ?? undefined}
                    groups={groups}
                    onChange={left =>
                      actions.setDraft(setCondition(draft, { left }))
                    }
                    error={leftIssue ? text.issueMessage(leftIssue) : undefined}
                  />
                  {groups.length === 0 ? (
                    <Text style={[ui.hint, { color: colors.muted }]}>
                      {t("builder.noValues")}
                    </Text>
                  ) : null}
                </>
              ) : (
                <ParamField
                  nodeId="condition"
                  field="left"
                  label={t("builder.left")}
                  hint={t("builder.leftHint")}
                  kind="text"
                  acceptsReferences
                  target={{ kind: "condition" }}
                  value={condition.left}
                  onChange={left =>
                    actions.setDraft(setCondition(draft, { left }))
                  }
                />
              )}
            </View>
            <View style={styles.operator}>
              <Text style={[ui.label, { color: colors.text }]}>
                {t("builder.operator")}
              </Text>
              <Segmented
                label={t("builder.operator")}
                value={condition.operator}
                options={operators.map(operator => ({
                  value: operator,
                  label: t(`builder.operators.${operator}`)
                }))}
                onChange={operator =>
                  actions.setDraft(setCondition(draft, { operator }))
                }
              />
            </View>
            <View style={[styles.cell, wide && styles.right]}>
              <Field
                ref={register(focusKeys.field("condition", "right"))}
                label={t("builder.right")}
                error={rightIssue ? text.issueMessage(rightIssue) : undefined}
                value={condition.right}
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={right =>
                  actions.setDraft(setCondition(draft, { right }))
                }
              />
            </View>
          </View>
        </View>
        {wide ? <Line height={16} /> : null}
      </View>

      <View style={[styles.branches, wide && styles.row]}>
        <Branch list="ifTrue" fork={wide ? "left" : "line"} />
        <Branch list="ifFalse" fork={wide ? "right" : "gap"} />
      </View>
    </View>
  )
}

const gap = 28

const styles = StyleSheet.create({
  section: { width: "100%" },
  center: { width: "100%", maxWidth: 720, alignSelf: "center" },
  card: { borderRadius: 18, padding: 18, gap: 14, width: "100%" },
  header: { flexDirection: "row", alignItems: "center", gap: 14 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center"
  },
  titles: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  divider: { height: 1 },
  confirm: { borderRadius: 12, padding: 14, gap: 12 },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  sentence: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  stacked: { flexDirection: "column", alignItems: "stretch", gap: 14 },
  word: {
    fontFamily: font.bold,
    fontSize: 16,
    lineHeight: 38,
    marginTop: 24
  },
  cell: { gap: 6 },
  left: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  operator: { gap: 6 },
  right: { flexGrow: 2, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  branches: { width: "100%" },
  row: { flexDirection: "row", alignItems: "flex-start", gap },
  branch: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    alignItems: "center"
  },
  stackedBranch: { flexBasis: "auto" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16
  },
  fork: { width: "100%", height: 28 },
  spacer: { height: 36 },
  forkBar: { position: "absolute", top: 0, height: 2 },
  forkLeft: { left: "50%", right: -gap / 2 - 1 },
  forkRight: { left: -gap / 2 - 1, right: "50%" },
  forkDrop: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "50%",
    width: 2,
    marginLeft: -1
  }
})
