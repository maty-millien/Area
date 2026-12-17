import { router } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import { createClients } from "../api/client"
import { useServer } from "../api/server"
import { normalizeServerAddress } from "../api/server-address"
import { type RequestError, toRequestError } from "../api/types"
import { ui, useColors } from "../lib/theme"
import { Button } from "../ui/button"
import { Field } from "../ui/field"
import { PageHeader } from "../ui/page-header"
import { Screen } from "../ui/screen"
import { RequestFailure } from "../ui/status"

export default function Server() {
  const colors = useColors()
  const { t } = useTranslation()
  const server = useServer()
  const [input, setInput] = useState(server.address)
  const [invalid, setInvalid] = useState(false)
  const [failure, setFailure] = useState<RequestError | null>(null)
  const [testing, setTesting] = useState(false)

  const save = async () => {
    setFailure(null)
    const address = normalizeServerAddress(input)
    setInvalid(address === null)
    if (address === null) return
    setTesting(true)
    const { error } = await createClients(address).api["about.json"].get()
    setTesting(false)
    if (error) {
      setFailure(toRequestError(error))
      return
    }
    await server.setAddress(address)
    if (router.canGoBack()) router.back()
    else router.replace("/")
  }

  return (
    <Screen title={t("server.title")}>
      <PageHeader title={t("server.title")} subtitle={t("server.intro")} />
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Field
          label={t("server.label")}
          value={input}
          onChangeText={setInput}
          error={invalid ? t("server.invalid") : undefined}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="url"
          inputMode="url"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
        />
        <Text style={[ui.body, { color: colors.muted }]}>
          {t("server.hint")}
        </Text>
        <Text style={[ui.hint, { color: colors.muted }]}>
          {t("server.current", { address: server.address })}
        </Text>
        {failure ? (
          <RequestFailure error={failure} onRetry={() => void save()} />
        ) : null}
        <View style={styles.actions}>
          <Button
            label={t("server.save")}
            busy={testing}
            onPress={() => void save()}
          />
        </View>
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 20, gap: 14, maxWidth: 560 },
  actions: { alignItems: "flex-start" }
})
