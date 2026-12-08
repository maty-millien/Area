import { Image, StyleSheet, Text, View, useColorScheme } from "react-native"

import dark from "../../assets/logo-dark.webp"
import light from "../../assets/logo.webp"
import { font, useColors } from "../lib/theme"

export function Logo() {
  const colors = useColors()
  const icon = useColorScheme() === "dark" ? dark : light
  return (
    <View style={styles.row}>
      <Image source={icon} style={styles.icon} alt="" />
      <Text style={[styles.wordmark, { color: colors.text }]}>AREA</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 40, height: 40, borderRadius: 9, borderCurve: "continuous" },
  wordmark: { fontFamily: font.extrabold, fontSize: 22, letterSpacing: 1.5 }
})
