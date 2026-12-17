import { StyleSheet, useColorScheme, View } from "react-native"

import { serviceLook, tintFill } from "@/src/lib/services"
import { useColors } from "@/src/lib/theme"

export function ServiceIcon({
  service,
  size = 36
}: {
  service: string
  size?: number
}) {
  const scheme = useColorScheme()
  const colors = useColors()
  const { icon: Icon, light, dark } = serviceLook(service)
  const tint = scheme === "dark" ? dark : light
  return (
    <View
      aria-hidden
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: tintFill(tint, colors.surface)
        }
      ]}
    >
      <Icon width={size * 0.56} height={size * 0.56} fill={tint} />
    </View>
  )
}

const styles = StyleSheet.create({
  tile: {
    alignItems: "center",
    justifyContent: "center",
    borderCurve: "continuous"
  }
})
