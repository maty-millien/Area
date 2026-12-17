import { useTranslation } from "react-i18next"
import { Platform, Text, type TextStyle } from "react-native"

import { formatDateTime, formatRelative } from "../../lib/format"

export function RelativeTime({
  iso,
  style
}: {
  iso: string
  style?: TextStyle | TextStyle[]
}) {
  const { i18n } = useTranslation()
  const full = formatDateTime(iso, i18n.language)
  return (
    <Text
      ref={node => {
        const element: unknown = node
        if (Platform.OS === "web" && element instanceof HTMLElement)
          element.setAttribute("title", full)
      }}
      style={style}
    >
      {formatRelative(iso, i18n.language)}
    </Text>
  )
}
