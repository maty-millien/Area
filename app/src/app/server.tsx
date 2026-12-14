import { router } from "expo-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import { createClients } from "../api/client"
import { useServer } from "../api/server"
import { Button } from "../components/button"
import { Field } from "../components/field"
import { Screen } from "../components/screen"
import { RequestFailure } from "../components/status"
import { type RequestError, toRequestError } from "../lib/request-error"
import { normalizeServerAddress } from "../lib/server-address"
import { ui, useColors } from "../lib/theme"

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
        {failure ? (
          <RequestFailure error={failure} onRetry={() => void save()} />
        ) : null}
        <Button
          label={t("server.save")}
          busy={testing}
          onPress={() => void save()}
        />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 18, gap: 14 }
})
