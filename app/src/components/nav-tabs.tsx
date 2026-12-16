import { Link } from "expo-router"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { font, ui, useColors, useKeyboardFocus } from "../lib/theme"
import { NavBadge } from "./nav-badge"
import { useInboxCount } from "./nav-inbox"
import { sections, useSection, useSectionLabels } from "./nav-sections"

function Tab({ section, href, icon: Icon }: (typeof sections)[number]) {
  const colors = useColors()
  const labels = useSectionLabels()
  const count = useInboxCount()
  const active = useSection() === section
  const { focused, ...focusEvents } = useKeyboardFocus()
  const shown = section === "inbox" ? count : 0
  return (
    <Link href={href} asChild>
      <Pressable
        role="link"
        aria-current={active ? "page" : undefined}
        accessibilityLabel={labels.accessible(section, shown)}
        {...focusEvents}
        style={StyleSheet.flatten([
          styles.tab,
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: -4,
            outlineColor: colors.secondary
          }
        ])}
      >
        <View
          style={[styles.pill, active && { backgroundColor: colors.accentBg }]}
        >
          <Icon
            width={22}
            height={22}
            fill={active ? colors.secondary : colors.muted}
            aria-hidden
          />
          <NavBadge count={shown} style={styles.badge} />
        </View>
        <Text
          style={[
            styles.label,
            ui.trim,
            {
              color: active ? colors.text : colors.muted,
              fontFamily: active ? font.bold : font.semibold
            }
          ]}
        >
          {labels.visible(section)}
        </Text>
      </Pressable>
    </Link>
  )
}

export function NavTabs() {
  const colors = useColors()
  const { t } = useTranslation()
  const { bottom } = useSafeAreaInsets()
  return (
    <View
      role="navigation"
      aria-label={t("nav.label")}
      style={[
        styles.bar,
        {
          paddingBottom: bottom,
          backgroundColor: colors.surface,
          borderTopColor: colors.border
        }
      ]}
    >
      {sections.map(item => (
        <Tab key={item.section} {...item} />
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
  tab: {
    flex: 1,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 6
  },
  pill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center"
  },
  badge: { position: "absolute", top: -2, end: 6 },
  label: { fontSize: 12 }
})
