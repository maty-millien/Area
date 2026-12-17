import {
  Link,
  type NativeStackHeaderProps,
  useRouter,
  usePathname
} from "expo-router"
import {
  useState,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef
} from "react"
import { useTranslation } from "react-i18next"
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
  Image,
  useColorScheme
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import BackIcon from "rn-remixicon/arrow-left-line"

import dark from "@/assets/logo-dark.webp"
import light from "@/assets/logo.webp"
import type { Api } from "@/src/api/client"
import { useSession } from "@/src/api/server"
import { useRequest } from "@/src/api/use-request"
import {
  sections,
  useNarrow,
  useSection,
  useSectionLabels,
  countLabel
} from "@/src/features/nav/sections"
import { ui, useColors, useKeyboardFocus, font } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"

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
        styles.tabsBar,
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

function NavBadge({ count, style }: { count: number; style?: ViewStyle }) {
  const colors = useColors()
  if (count === 0) return null
  return (
    <View
      aria-hidden
      style={[styles.badgeBadge, { backgroundColor: colors.accent }, style]}
    >
      <Text style={[styles.text, ui.trim, { color: colors.onAccent }]}>
        {countLabel(count)}
      </Text>
    </View>
  )
}

const InboxCount = createContext(0)

export function InboxCountProvider({
  signedIn,
  children
}: {
  signedIn: boolean
  children: ReactNode
}) {
  const pathname = usePathname()
  const load = useCallback(
    async (client: Api) =>
      signedIn ? client.api.inbox.get() : { data: [], error: null },
    [signedIn]
  )
  const { data, refetch } = useRequest<{ id: string }[]>(load)
  const shown = useRef(pathname)

  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    refetch()
  }, [pathname, refetch])

  return (
    <InboxCount.Provider value={data?.length ?? 0}>
      {children}
    </InboxCount.Provider>
  )
}

const useInboxCount = () => useContext(InboxCount)

function Logo() {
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
  },
  tabsBar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth },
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
  label: { fontSize: 12 },
  badgeBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center"
  },
  text: {
    fontFamily: font.bold,
    fontSize: 11,
    fontVariant: ["tabular-nums"]
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { width: 32, height: 32, borderRadius: 8, borderCurve: "continuous" },
  wordmark: { fontFamily: font.extrabold, fontSize: 18, letterSpacing: 1 }
})
