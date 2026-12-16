import { StyleSheet, Text, View } from "react-native"
import ArrowIcon from "rn-remixicon/arrow-right-s-line"
import BranchIcon from "rn-remixicon/git-branch-line"

import type { Graph } from "../api/types"
import { ui, useColors } from "../lib/theme"
import { ServiceIcon } from "./service-icon"
import { flowOf } from "./workflow-text"

const limit = 5

export function FlowIcons({ graph }: { graph: Graph }) {
  const colors = useColors()
  const items = flowOf(graph)
  const shown = items.slice(0, limit)
  const hidden = items.length - shown.length
  return (
    <View aria-hidden style={styles.row}>
      {shown.map((item, index) => (
        <View key={item.key} style={styles.item}>
          {index > 0 ? (
            <ArrowIcon width={16} height={16} fill={colors.muted} />
          ) : null}
          {item.kind === "service" ? (
            <ServiceIcon service={item.service} size={28} />
          ) : (
            <View style={[styles.branch, { backgroundColor: colors.subtle }]}>
              <BranchIcon width={16} height={16} fill={colors.muted} />
            </View>
          )}
        </View>
      ))}
      {hidden > 0 ? (
        <Text style={[ui.hint, { color: colors.muted }]}>+{hidden}</Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: 2 },
  branch: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  }
})
