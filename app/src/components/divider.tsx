import { StyleSheet, View } from "react-native"

import { useColors } from "../lib/theme"

export function Divider() {
  const colors = useColors()
  return <View style={[styles.divider, { backgroundColor: colors.border }]} />
}

const styles = StyleSheet.create({
  divider: { height: 1, marginVertical: 4 }
})
