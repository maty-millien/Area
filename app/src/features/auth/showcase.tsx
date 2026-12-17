import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"
import ArrowIcon from "rn-remixicon/arrow-right-line"

import { font, ui, useColors } from "../../lib/theme"
import { ServiceIcon } from "../../ui/service-icon"

const examples = [
  { id: "ci", from: "github", to: "discord" },
  { id: "pause", from: "timer", to: "inbox" },
  { id: "frost", from: "weather", to: "gmail" },
  { id: "holiday", from: "ical", to: "gcalendar" }
] as const

export function AuthShowcase() {
  const colors = useColors()
  const { t } = useTranslation()
  return (
    <View style={styles.panel}>
      <View style={styles.text}>
        <Text
          role="heading"
          aria-level={2}
          style={[styles.title, { color: colors.text }]}
        >
          {t("auth.pitch.title")}
        </Text>
        <Text style={[ui.body, styles.body, { color: colors.muted }]}>
          {t("auth.pitch.body")}
        </Text>
      </View>
      <View role="list" style={styles.list}>
        {examples.map((example, index) => (
          <View
            key={example.id}
            role="listitem"
            style={[
              styles.card,
              { backgroundColor: colors.surface },
              index % 2 === 1 && styles.shifted
            ]}
          >
            <ServiceIcon service={example.from} size={36} />
            <ArrowIcon width={16} height={16} fill={colors.muted} aria-hidden />
            <ServiceIcon service={example.to} size={36} />
            <Text style={[ui.label, styles.label, { color: colors.text }]}>
              {t(`auth.pitch.examples.${example.id}`)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { flex: 1, maxWidth: 480, gap: 32, justifyContent: "center" },
  text: { gap: 12 },
  title: { fontFamily: font.bold, fontSize: 34, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 24 },
  list: { gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    padding: 12,
    maxWidth: 400
  },
  shifted: { marginLeft: 40 },
  label: { flex: 1, marginLeft: 4 }
})
