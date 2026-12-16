import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, Text, View } from "react-native"
import LogoutIcon from "rn-remixicon/logout-box-r-line"
import ServerIcon from "rn-remixicon/server-line"

import { canChangeServer } from "../api/client"
import { useAuth, useServer } from "../api/server"
import { useSession } from "../api/session"
import { Button } from "../components/button"
import { PageHeader } from "../components/page-header"
import { Screen } from "../components/screen"
import { Segmented } from "../components/segmented"
import { ServiceConnections } from "../components/service-connections"
import { SettingsCard, SettingsSection } from "../components/settings-section"
import { changeLanguage } from "../i18n"
import { isLanguage, languages } from "../i18n/languages"
import { readConnectionOutcome } from "../lib/connections"
import { font, ui, useColors } from "../lib/theme"

export default function Settings() {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  const router = useRouter()
  const { address } = useServer()
  const auth = useAuth()
  const { data: session } = useSession()
  const params = useLocalSearchParams<{ connected?: string; error?: string }>()
  const [outcome] = useState(() => readConnectionOutcome(params))
  const returned = Boolean(params.connected ?? params.error)
  const current = isLanguage(i18n.language) ? i18n.language : "en"
  const name = session?.user.name ?? ""
  const email = session?.user.email ?? ""
  const initial = (name || email).trim().charAt(0).toUpperCase()

  useEffect(() => {
    if (returned && Platform.OS === "web")
      window.history.replaceState(window.history.state, "", "/settings")
  }, [returned])

  return (
    <Screen title={t("settings.title")} scroll>
      <PageHeader title={t("settings.title")} subtitle={t("settings.intro")} />
      <ServiceConnections initialOutcome={outcome} />
      <SettingsSection title={t("settings.language")}>
        <SettingsCard>
          <View style={styles.row}>
            <Text style={[ui.body, styles.grow, { color: colors.muted }]}>
              {t("settings.languageHint")}
            </Text>
            <Segmented
              label={t("settings.language")}
              value={current}
              options={languages.map(language => ({
                value: language,
                label: t(`languages.${language}`)
              }))}
              onChange={language => void changeLanguage(language)}
            />
          </View>
        </SettingsCard>
      </SettingsSection>
      {canChangeServer ? (
        <SettingsSection title={t("settings.server")}>
          <SettingsCard>
            <View style={styles.row}>
              <View
                aria-hidden
                style={[styles.badge, { backgroundColor: colors.subtle }]}
              >
                <ServerIcon width={20} height={20} fill={colors.muted} />
              </View>
              <View style={styles.grow}>
                <Text style={[ui.hint, { color: colors.muted }]}>
                  {t("settings.serverCurrent")}
                </Text>
                <Text
                  selectable
                  style={[ui.label, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {address}
                </Text>
              </View>
              <Button
                variant="secondary"
                label={t("settings.changeServer")}
                onPress={() => router.navigate("/server")}
              />
            </View>
          </SettingsCard>
        </SettingsSection>
      ) : null}
      <SettingsSection title={t("settings.account")}>
        <SettingsCard>
          <View style={styles.row}>
            <View
              aria-hidden
              style={[styles.avatar, { backgroundColor: colors.successBg }]}
            >
              <Text style={[styles.initial, { color: colors.successFg }]}>
                {initial}
              </Text>
            </View>
            <View style={styles.grow}>
              {name ? (
                <Text style={[ui.label, { color: colors.text }]}>{name}</Text>
              ) : null}
              <Text
                aria-label={t("settings.signedInAs", { email })}
                style={[ui.body, { color: colors.muted }]}
              >
                {email}
              </Text>
            </View>
            <Button
              variant="ghost"
              label={t("settings.signOut")}
              leadingIcon={
                <LogoutIcon
                  width={18}
                  height={18}
                  fill={colors.muted}
                  aria-hidden
                />
              }
              onPress={() => void auth.signOut()}
            />
          </View>
        </SettingsCard>
      </SettingsSection>
    </Screen>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 14
  },
  grow: { flex: 1, minWidth: 160, gap: 2 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center"
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center"
  },
  initial: { fontFamily: font.bold, fontSize: 18 }
})
