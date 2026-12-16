import { type ComponentRef, useEffect, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from "react-native"
import DeleteIcon from "rn-remixicon/delete-bin-line"
import BranchIcon from "rn-remixicon/git-branch-line"

import type { Operator } from "../../api/types"
import { issuesAt } from "../../builder/errors"
import { setCondition } from "../../builder/graph"
import { branchSize } from "../../builder/places"
import { ui, useColors } from "../../lib/theme"
import { Button } from "../button"
import { Field } from "../field"
import { Heading } from "../heading"
import { RadioGroup } from "../radio-group"
import { focusKeys, useBuilder } from "./context"
import { ParamField } from "./param-field"
import { StepList } from "./step-list"

const operators: readonly Operator[] = ["equals", "contains"]

// Two branches side by side need about 900 px; below, they stack.
const sideBySide = 900

function Branch({ list }: { list: "ifTrue" | "ifFalse" }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <View role="group" aria-labelledby={id} style={styles.branch}>
      <Heading id={id} level={2}>
        {t(`builder.branches.${list}`)}
      </Heading>
      <StepList list={list} />
    </View>
  )
}

// The optional condition, always after the steps: the draft has one slot for
// it, so the builder offers "Add a condition" only while it is empty, and a
// branch has no such button. A nested condition or merging branches can't be
// built, not just refused.
export function ConditionSection() {
  const colors = useColors()
  const { t } = useTranslation()
  const { width } = useWindowDimensions()
  const { draft, text, issues, register, focus, actions } = useBuilder()
  const [confirming, setConfirming] = useState(false)
  const cancel = useRef<ComponentRef<typeof Pressable>>(null)
  useEffect(() => {
    if (confirming) cancel.current?.focus()
  }, [confirming])

  const { condition } = draft
  if (!condition)
    return (
      <View style={styles.start}>
        <Button
          ref={register(focusKeys.addCondition)}
          variant="secondary"
          label={t("builder.addCondition")}
          leadingIcon={
            <BranchIcon width={18} height={18} fill={colors.text} aria-hidden />
          }
          onPress={actions.addCondition}
        />
      </View>
    )

  const steps = branchSize(draft)
  const [rightIssue] = issuesAt(issues, "condition", "right")

  return (
    <View style={styles.section}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.header}>
          <View style={styles.title}>
            <Heading level={2}>{t("builder.condition")}</Heading>
            <Text style={[ui.body, { color: colors.muted }]}>
              {t("builder.conditionIntro")}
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
            <View style={styles.row}>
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

        <ParamField
          nodeId="condition"
          field="left"
          label={t("builder.left")}
          hint={t("builder.leftHint")}
          kind="text"
          acceptsReferences
          target={{ kind: "condition" }}
          value={condition.left}
          onChange={left => actions.setDraft(setCondition(draft, { left }))}
        />
        <Text style={[ui.label, { color: colors.text }]}>
          {t("builder.operator")}
        </Text>
        <RadioGroup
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

      <View
        style={[
          styles.branches,
          { flexDirection: width >= sideBySide ? "row" : "column" }
        ]}
      >
        <Branch list="ifTrue" />
        <Branch list="ifFalse" />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: 14 },
  card: { borderRadius: 18, padding: 18, gap: 14 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  title: { flex: 1, gap: 6 },
  confirm: { borderRadius: 12, padding: 14, gap: 12 },
  row: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  branches: { gap: 14, alignItems: "flex-start" },
  branch: { flex: 1, gap: 14, width: "100%", minWidth: 0 },
  start: { alignItems: "flex-start" }
})
