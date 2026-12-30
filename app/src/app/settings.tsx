import { useLocalSearchParams, useRouter } from "expo-router"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, Text, View } from "react-native"
import LogoutIcon from "rn-remixicon/logout-box-r-line"
import ServerIcon from "rn-remixicon/server-line"

import { canChangeServer } from "@/src/api/client"
import { useAuth, useServer, useSession } from "@/src/api/server"
import { readConnectionOutcome } from "@/src/features/settings/connections"
import { SettingsCard, SettingsSection } from "@/src/features/settings/section"
import { ServiceConnections } from "@/src/features/settings/service-connections"
import { font, ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"
import { LanguagePicker } from "@/src/ui/language-picker"
import { PageHeader } from "@/src/ui/page-header"
import { Screen } from "@/src/ui/screen"

export default function Settings() {
  const colors = useColors()
  const { t } = useTranslation()
  const router = useRouter()
  const { address } = useServer()
  const auth = useAuth()
  const { data: session } = useSession()
  const params = useLocalSearchParams<{ connected?: string; error?: string }>()
  const [outcome] = useState(() => readConnectionOutcome(params))
  const returned = Boolean(params.connected ?? params.error)
  const name = session?.user.name ?? ""
  const email = session?.user.email ?? ""
  const initial = (name || email).trim().charAt(0).toUpperCase()

  useEffect(() => {
    if (returned && Platform.OS === "web")
      window.history.replaceState(window.history.state, "", "/settings")
  }, [returned])

  return (
    <Screen title={t("settings.title")}>
      <PageHeader title={t("settings.title")} subtitle={t("settings.intro")} />
      <ServiceConnections initialOutcome={outcome} />
      <SettingsSection title={t("settings.language")}>
        <SettingsCard>
          <View style={styles.row}>
            <Text style={[ui.body, styles.grow, { color: colors.muted }]}>
              {t("settings.languageHint")}
            </Text>
            <LanguagePicker />
          </View>
        </SettingsCard>
      </SettingsSection>
      {canChangeServer ? (
        <SettingsSection title={t("server.title")}>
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
              <Text style={[ui.body, { color: colors.muted }]}>{email}</Text>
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
