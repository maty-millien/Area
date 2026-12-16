import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"
import BranchIcon from "rn-remixicon/git-branch-line"

import { type ListName, listOf } from "../../builder/graph"
import { ui, useColors } from "../../lib/theme"
import { InsertButton, Line, Pill } from "./connector"
import { focusKeys, useBuilder } from "./context"
import { NodeCard } from "./node-card"

// The reactions of one list as a chain of cards, with a button on each link
// to insert a step there and one at the end. The main list starts with the
// trigger, so a screen reader announces the whole chain and its length, and
// ends with the offer of a condition while there is none. A branch may be
// empty, which the subject allows and our model reads as "the workflow ends".
export function StepList({ list }: { list: ListName }) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, text, register, actions } = useBuilder()
  const nodes = listOf(draft, list) ?? []
  const main = list === "steps"
  const branch = main ? null : t(`builder.branches.${list}`)

  return (
    <View style={styles.column}>
      {main || nodes.length > 0 ? (
        <View role="list" aria-label={branch ?? t("builder.steps")}>
          {main ? (
            <View role="listitem">
              <NodeCard
                nodeId="trigger"
                kind="action"
                type={draft.trigger.type}
                params={draft.trigger.params}
                level={2}
              />
            </View>
          ) : null}
          {nodes.map((node, index) => {
            const previous =
              index > 0 ? nodes[index - 1]?.id : main ? "trigger" : undefined
            return (
              <View key={node.id} role="listitem">
                {previous ? (
                  <InsertButton
                    label={t("builder.insertStep", {
                      step: text.nodeName(draft, previous)
                    })}
                    onPress={() => actions.add(list, index)}
                  />
                ) : (
                  <Line />
                )}
                <NodeCard
                  nodeId={node.id}
                  kind="reaction"
                  type={node.type}
                  params={node.params}
                  level={main ? 2 : 3}
                />
              </View>
            )
          })}
        </View>
      ) : null}
      <Line />
      <View style={styles.end}>
        <Pill
          ref={register(focusKeys.add(list))}
          label={t("builder.addStep")}
          accessibleLabel={
            branch ? t("builder.addStepTo", { branch }) : undefined
          }
          onPress={() => actions.add(list)}
        />
        {main && !draft.condition ? (
          <Pill
            ref={register(focusKeys.addCondition)}
            label={t("builder.addCondition")}
            icon={BranchIcon}
            onPress={actions.addCondition}
          />
        ) : null}
      </View>
      {!main && nodes.length === 0 ? (
        <Text style={[ui.body, styles.note, { color: colors.muted }]}>
          {t("builder.emptyBranch")}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  column: { width: "100%" },
  end: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10
  },
  note: { textAlign: "center", marginTop: 12 }
})
