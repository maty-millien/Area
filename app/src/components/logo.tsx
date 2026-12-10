import { Image, StyleSheet, Text, View, useColorScheme } from "react-native"

import dark from "../../assets/logo-dark.webp"
import light from "../../assets/logo.webp"
import { font, ui, useColors } from "../lib/theme"

export function Logo() {
  const colors = useColors()
  const icon = useColorScheme() === "dark" ? dark : light
  return (
    <View style={styles.row}>
      <Image source={icon} style={styles.icon} alt="" />
      <Text style={[styles.wordmark, ui.trim, { color: colors.text }]}>
        AREA
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { width: 32, height: 32, borderRadius: 8, borderCurve: "continuous" },
  wordmark: { fontFamily: font.extrabold, fontSize: 18, letterSpacing: 1 }
})
