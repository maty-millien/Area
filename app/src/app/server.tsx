import { router } from "expo-router"
import { type ComponentRef, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, type TextInput, View } from "react-native"

import { createClients } from "@/src/api/client"
import { useServer } from "@/src/api/server"
import { isAreaAnswer, normalizeServerAddress } from "@/src/api/server-address"
import { type RequestError, toRequestError } from "@/src/api/types"
import { ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"
import { Field } from "@/src/ui/field"
import { PageHeader } from "@/src/ui/page-header"
import { Screen } from "@/src/ui/screen"
import { RequestFailure } from "@/src/ui/status"

export default function Server() {
  const colors = useColors()
  const { t } = useTranslation()
  const server = useServer()
  const [input, setInput] = useState(server.address)
  const [problem, setProblem] = useState<"invalid" | "notArea" | null>(null)
  const [failure, setFailure] = useState<RequestError | null>(null)
  const [testing, setTesting] = useState(false)
  const field = useRef<ComponentRef<typeof TextInput>>(null)

  const refuse = (reason: "invalid" | "notArea") => {
    setProblem(reason)
    field.current?.focus()
  }

  const save = async () => {
    setFailure(null)
    setProblem(null)
    const address = normalizeServerAddress(input)
    if (address === null) {
      refuse("invalid")
      return
    }
    setTesting(true)
    const { data, error } = await createClients(address)
      .api["about.json"].get()
      .catch(() => ({ data: null, error: null }))
    setTesting(false)
    const requestError = error ? toRequestError(error) : null
    const missing =
      requestError?.kind === "status" && requestError.status === 404
    if (missing || (!requestError && !isAreaAnswer(data))) {
      refuse("notArea")
      return
    }
    if (requestError) {
      setFailure(requestError)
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
          ref={field}
          label={t("server.label")}
          value={input}
          onChangeText={setInput}
          error={problem ? t(`server.${problem}`) : undefined}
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
