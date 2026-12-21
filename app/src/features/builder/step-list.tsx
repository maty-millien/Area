import type { ListName } from "@shared/graph"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"
import BranchIcon from "rn-remixicon/git-branch-line"

import { InsertButton, Line, Pill } from "@/src/features/builder/connector"
import { focusKeys, useBuilder } from "@/src/features/builder/context"
import { listOf } from "@/src/features/builder/graph"
import { NodeCard } from "@/src/features/builder/node-card"
import { ui, useColors } from "@/src/lib/theme"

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
