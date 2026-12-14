import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import { canChangeServer } from "../api/client"
import { useAuth, useServer } from "../api/server"
import { useSession } from "../api/session"
import { Button } from "../components/button"
import { Heading } from "../components/heading"
import { RadioGroup } from "../components/radio-group"
import { Screen } from "../components/screen"
import { TextLink } from "../components/text-link"
import { changeLanguage } from "../i18n"
import { isLanguage, languages } from "../i18n/languages"
import { ui, useColors } from "../lib/theme"

export default function Settings() {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  const { address } = useServer()
  const auth = useAuth()
  const { data: session } = useSession()
  const current = isLanguage(i18n.language) ? i18n.language : "en"
  const card = [styles.card, { backgroundColor: colors.surface }]

  return (
    <Screen title={t("settings.title")}>
      <View style={card}>
        <Heading level={2}>{t("settings.language")}</Heading>
        <RadioGroup
          label={t("settings.language")}
          value={current}
          options={languages.map(language => ({
            value: language,
            label: t(`languages.${language}`)
          }))}
          onChange={language => void changeLanguage(language)}
        />
      </View>
      {canChangeServer ? (
        <View style={card}>
          <Heading level={2}>{t("settings.server")}</Heading>
          <Text style={[ui.body, { color: colors.text }]}>
            {t("server.current", { address })}
          </Text>
          <View style={styles.start}>
            <TextLink href="/server" label={t("settings.changeServer")} />
          </View>
        </View>
      ) : null}
      <View style={card}>
        <Heading level={2}>{t("settings.account")}</Heading>
        <Text style={[ui.body, { color: colors.text }]}>
          {t("settings.signedInAs", { email: session?.user.email ?? "" })}
        </Text>
        <View style={styles.start}>
          <Button
            variant="secondary"
            label={t("settings.signOut")}
            onPress={() => void auth.signOut()}
          />
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 18, gap: 14 },
  start: { alignItems: "flex-start" }
})
