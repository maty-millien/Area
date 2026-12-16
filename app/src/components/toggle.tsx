import { useEffect, useState } from "react"
import {
  Animated,
  Easing,
  type KeyDownEvent,
  Pressable,
  StyleSheet,
  useColorScheme
} from "react-native"

import { useColors, useKeyboardFocus } from "../lib/theme"

const width = 46
const height = 28
const inset = 2
const thumb = height - inset * 2
const stretch = 6

export function Toggle({
  label,
  value,
  onChange,
  disabled = false
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  const colors = useColors()
  const dark = useColorScheme() === "dark"
  const { focused, ...focusEvents } = useKeyboardFocus()
  const [pressed, setPressed] = useState(false)
  const [progress] = useState(() => new Animated.Value(value ? 1 : 0))
  const [squeeze] = useState(() => new Animated.Value(0))

  useEffect(() => {
    Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: 220,
      easing: Easing.bezier(0.3, 0.7, 0.2, 1),
      useNativeDriver: false
    }).start()
  }, [progress, value])

  useEffect(() => {
    Animated.timing(squeeze, {
      toValue: pressed ? 1 : 0,
      duration: 160,
      easing: Easing.bezier(0.25, 0.46, 0.45, 0.94),
      useNativeDriver: false
    }).start()
  }, [pressed, squeeze])

  const off = dark ? "#3A3A40" : "#E3E3E8"
  const travel = width - inset * 2 - thumb
  const thumbWidth = Animated.add(thumb, Animated.multiply(squeeze, stretch))
  const left = Animated.add(
    inset,
    Animated.subtract(
      Animated.multiply(progress, travel),
      Animated.multiply(Animated.multiply(progress, squeeze), stretch)
    )
  )

  const toggle = () => {
    if (!disabled) onChange(!value)
  }

  const onKeyDown = (event: KeyDownEvent) => {
    const { key } = event.nativeEvent
    if (key !== " " && key !== "Spacebar") return
    event.preventDefault()
    toggle()
  }

  return (
    <Pressable
      role="switch"
      aria-checked={value}
      aria-label={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={toggle}
      onKeyDown={onKeyDown}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      {...focusEvents}
      style={[
        styles.target,
        disabled && styles.disabled,
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <Animated.View
        style={[
          styles.track,
          {
            backgroundColor: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [off, colors.accent]
            })
          }
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            dark ? styles.thumbDark : styles.thumbLight,
            { left, width: thumbWidth }
          ]}
        />
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  target: { borderRadius: height / 2 },
  disabled: { opacity: 0.45 },
  track: {
    width,
    height,
    borderRadius: height / 2
  },
  thumb: {
    position: "absolute",
    top: inset,
    height: thumb,
    borderRadius: thumb / 2,
    backgroundColor: "#FFFFFF"
  },
  thumbLight: {
    boxShadow:
      "0px 3px 8px rgba(0, 0, 0, 0.15), 0px 3px 1px rgba(0, 0, 0, 0.06), 0px 0px 0px 0.5px rgba(0, 0, 0, 0.04)"
  },
  thumbDark: {
    boxShadow: "0px 3px 8px rgba(0, 0, 0, 0.35), 0px 3px 1px rgba(0, 0, 0, 0.1)"
  }
})
