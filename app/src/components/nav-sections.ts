import { usePathname } from "expo-router"
import { useTranslation } from "react-i18next"
import { useWindowDimensions } from "react-native"
import FlowIcon from "rn-remixicon/flashlight-line"
import InboxIcon from "rn-remixicon/inbox-2-line"
import SettingsIcon from "rn-remixicon/settings-3-line"

import { useSession } from "../api/session"

export const sections = [
  { section: "workflows", href: "/", icon: FlowIcon },
  { section: "inbox", href: "/inbox", icon: InboxIcon },
  { section: "settings", href: "/settings", icon: SettingsIcon }
] as const

export type Section = (typeof sections)[number]["section"]

const sectionOf = (pathname: string): Section | null => {
  if (pathname.startsWith("/inbox")) return "inbox"
  if (pathname.startsWith("/settings")) return "settings"
  if (
    pathname === "/" ||
    pathname.startsWith("/workflows") ||
    pathname.startsWith("/runs")
  )
    return "workflows"
  return null
}

export const useSection = () => sectionOf(usePathname())

export const useNarrow = () => useWindowDimensions().width < 700

export const useTabBar = () => {
  const narrow = useNarrow()
  const { data: session } = useSession()
  return narrow && !!session
}

export const countLabel = (count: number) =>
  count > 99 ? "99+" : String(count)

export const useSectionLabels = () => {
  const { t } = useTranslation()
  return {
    visible: (section: Section) => t(`nav.${section}`),
    accessible: (section: Section, count: number) =>
      section === "inbox" && count > 0
        ? t("nav.inboxWithCount", { count })
        : t(`nav.${section}`)
  }
}
