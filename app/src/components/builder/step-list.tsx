import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"
import AddIcon from "rn-remixicon/add-line"

import { type ListName, listOf } from "../../builder/graph"
import { ui, useColors } from "../../lib/theme"
import { Button } from "../button"
import { focusKeys, useBuilder } from "./context"
import { NodeCard } from "./node-card"

// The reactions of one list, as a list, with the button that adds one at its
// end. The main list starts with the trigger, so a screen reader announces
// the whole chain and its length. A branch has no trigger and may be empty,
// which the subject allows and our model reads as "the workflow ends".
export function StepList({ list }: { list: ListName }) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, register, actions } = useBuilder()
  const nodes = listOf(draft, list) ?? []
  const main = list === "steps"
  const branch = main ? null : t(`builder.branches.${list}`)

  return (
    <View style={styles.column}>
      {main || nodes.length > 0 ? (
        <View
          role="list"
          aria-label={branch ?? t("builder.steps")}
          style={styles.list}
        >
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
          {nodes.map(node => (
            <View key={node.id} role="listitem">
              <NodeCard
                nodeId={node.id}
                kind="reaction"
                type={node.type}
                params={node.params}
                level={main ? 2 : 3}
              />
            </View>
          ))}
        </View>
      ) : (
        <Text style={[ui.body, { color: colors.muted }]}>
          {t("builder.emptyBranch")}
        </Text>
      )}
      <View style={styles.start}>
        <Button
          ref={register(focusKeys.add(list))}
          variant="secondary"
          label={t("builder.addStep")}
          accessibleLabel={
            branch ? t("builder.addStepTo", { branch }) : undefined
          }
          leadingIcon={
            <AddIcon width={18} height={18} fill={colors.text} aria-hidden />
          }
          onPress={() => actions.add(list)}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  column: { gap: 14 },
  list: { gap: 14 },
  start: { alignItems: "flex-start" }
})
