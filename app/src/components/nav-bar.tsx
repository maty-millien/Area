import { Link, type NativeStackHeaderProps, useRouter } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import BackIcon from "rn-remixicon/arrow-left-line"

import { useSession } from "../api/session"
import { ui, useColors, useKeyboardFocus } from "../lib/theme"
import { Button } from "./button"
import { Logo } from "./logo"
import { NavBadge } from "./nav-badge"
import { useInboxCount } from "./nav-inbox"
import {
  sections,
  useNarrow,
  useSection,
  useSectionLabels
} from "./nav-sections"

const idOf = (params: unknown) =>
  typeof params === "object" &&
  params !== null &&
  "id" in params &&
  typeof params.id === "string"
    ? params.id
    : ""

const parentOf = (name: string, params: unknown) => {
  if (name === "workflows/[id]/edit") return `/workflows/${idOf(params)}`
  if (["workflows/[id]/index", "workflows/new", "runs/[id]"].includes(name))
    return "/"
  if (name === "server") return "/sign-in"
  return null
}

function NavLink({ section, href, icon: Icon }: (typeof sections)[number]) {
  const colors = useColors()
  const labels = useSectionLabels()
  const count = useInboxCount()
  const active = useSection() === section
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  const ink = active || hovered ? colors.text : colors.muted
  const shown = section === "inbox" ? count : 0
  return (
    <Link href={href} asChild>
      <Pressable
        role="link"
        aria-current={active ? "page" : undefined}
        accessibilityLabel={labels.accessible(section, shown)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        {...focusEvents}
        style={StyleSheet.flatten([
          styles.link,
          {
            backgroundColor: active
              ? colors.accentBg
              : hovered
                ? colors.subtle
                : "transparent"
          },
          focused && {
            outlineStyle: "solid",
            outlineWidth: 2,
            outlineOffset: 2,
            outlineColor: colors.secondary
          }
        ])}
      >
        <Icon
          width={18}
          height={18}
          fill={active ? colors.secondary : ink}
          aria-hidden
        />
        <Text style={[ui.label, ui.trim, { color: ink }]}>
          {labels.visible(section)}
        </Text>
        <NavBadge count={shown} />
      </Pressable>
    </Link>
  )
}

export function NavBar({ back, navigation, route }: NativeStackHeaderProps) {
  const colors = useColors()
  const { t } = useTranslation()
  const router = useRouter()
  const { top } = useSafeAreaInsets()
  const narrow = useNarrow()
  const { data: session } = useSession()
  const parent = parentOf(route.name, route.params)
  const signedIn = !!session && route.name !== "server"

  const goBack = () => {
    if (back) navigation.goBack()
    else if (parent) router.replace(parent)
  }

  return (
    <View
      role="banner"
      style={[
        styles.bar,
        { paddingTop: top, backgroundColor: colors.surface },
        narrow && styles.narrow
      ]}
    >
      {parent ? (
        <Button
          variant="ghost"
          icon={BackIcon}
          label={t("builder.back")}
          onPress={goBack}
        />
      ) : null}
      <Logo />
      {signedIn && !narrow ? (
        <View
          role="navigation"
          aria-label={t("nav.label")}
          style={styles.links}
        >
          {sections.map(item => (
            <NavLink key={item.section} {...item} />
          ))}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 20
  },
  narrow: { minHeight: 56, paddingHorizontal: 12, gap: 8 },
  links: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginStart: 20
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 10
  }
})
