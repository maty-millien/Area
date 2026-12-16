import { useRef, useState } from "react"
import { StyleSheet, useColorScheme } from "react-native"

const light = {
  page: "#F4F4F7",
  surface: "#FFFFFF",
  subtle: "#E4E4EA",
  border: "#D4D4DC",
  text: "#15151B",
  muted: "#55555F",
  accent: "#038013",
  accentBg: "#E3F5E5",
  onAccent: "#FFFFFF",
  secondary: "#047F21",
  errorBg: "#FEF0EE",
  errorFg: "#C8393A",
  successBg: "#E1FCE6",
  successFg: "#047E39",
  infoBg: "#ECF5FE",
  infoFg: "#006EBE"
}

const dark: typeof light = {
  page: "#0B0B0E",
  surface: "#17171C",
  subtle: "#2B2B33",
  border: "#3B3B44",
  text: "#F1F1F9",
  muted: "#A9A9B4",
  accent: "#67DC66",
  accentBg: "#14301B",
  onAccent: "#111318",
  secondary: "#59DE65",
  errorBg: "#371614",
  errorFg: "#FF7E77",
  successBg: "#0B2913",
  successFg: "#3CC96A",
  infoBg: "#0A233A",
  infoFg: "#61B0FE"
}

export const useColors = () => (useColorScheme() === "dark" ? dark : light)

export const font = {
  regular: "Onest_400Regular",
  semibold: "Onest_600SemiBold",
  bold: "Onest_700Bold",
  extrabold: "Onest_800ExtraBold"
}

const capTrim = { textBoxTrim: "trim-both", textBoxEdge: "cap alphabetic" }

export const ui = StyleSheet.create({
  title: { fontFamily: font.bold, fontSize: 26, letterSpacing: -0.3 },
  body: { fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: font.semibold, fontSize: 14 },
  hint: { fontFamily: font.semibold, fontSize: 12 },
  control: { height: 38, borderRadius: 12 },
  trim: { ...capTrim, includeFontPadding: false }
})

export function useKeyboardFocus() {
  const pointer = useRef(false)
  const [focused, setFocused] = useState(false)
  return {
    focused,
    onPointerDown: () => (pointer.current = true),
    onFocus: () => setFocused(!pointer.current),
    onBlur: () => {
      pointer.current = false
      setFocused(false)
    }
  }
}
