import type { ComponentType } from "react"
import type { SvgProps } from "react-native-svg"
import CalendarIcon from "rn-remixicon/calendar-event-line"
import DiscordIcon from "rn-remixicon/discord-fill"
import GithubIcon from "rn-remixicon/github-fill"
import InboxIcon from "rn-remixicon/inbox-2-line"
import MailIcon from "rn-remixicon/mail-line"
import PlugIcon from "rn-remixicon/plug-line"
import RssIcon from "rn-remixicon/rss-line"
import WeatherIcon from "rn-remixicon/sun-cloudy-line"
import TimerIcon from "rn-remixicon/timer-line"

type Look = {
  icon: ComponentType<SvgProps>
  light: string
  dark: string
}

const looks: Record<string, Look> = {
  gmail: { icon: MailIcon, light: "#C5221F", dark: "#FF8A80" },
  gcalendar: { icon: CalendarIcon, light: "#1A67D2", dark: "#8AB4F8" },
  github: { icon: GithubIcon, light: "#24292F", dark: "#E6EDF3" },
  discord: { icon: DiscordIcon, light: "#4752C4", dark: "#A5ACFF" },
  timer: { icon: TimerIcon, light: "#9A5B00", dark: "#F5B54A" },
  ical: { icon: RssIcon, light: "#7A3EC8", dark: "#C9A4FF" },
  weather: { icon: WeatherIcon, light: "#0B7285", dark: "#66D9E8" },
  inbox: { icon: InboxIcon, light: "#038013", dark: "#67DC66" }
}

const fallback: Look = { icon: PlugIcon, light: "#6B6B73", dark: "#9D9DA6" }

export const serviceOf = (typeId: string) => typeId.split(".")[0] ?? ""

export const serviceLook = (serviceId: string) => looks[serviceId] ?? fallback

const channels = (hex: string) =>
  [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16))

export const tintFill = (tint: string, base: string, amount = 0.12) => {
  const over = channels(tint)
  const under = channels(base)
  return `#${under
    .map((value, index) =>
      Math.round(value + ((over[index] ?? value) - value) * amount)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`
}
