import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, Text, View } from "react-native"

import { type Api, appUrl } from "../api/client"
import { useApi } from "../api/server"
import { useRequest } from "../api/use-request"
import {
  type ConnectionOutcome,
  readConnectionOutcomeFromUrl
} from "../lib/connections"
import { type RequestError, toRequestError } from "../lib/request-error"
import { ui, useColors } from "../lib/theme"
import { Alert } from "./alert"
import { Button } from "./button"
import { Divider } from "./divider"
import { Heading } from "./heading"
import { Loading, RequestFailure, useRequestErrorMessage } from "./status"

type ServiceConnection = NonNullable<
  Awaited<ReturnType<Api["api"]["services"]["get"]>>["data"]
>[number]

type Failure = { title: string; body: string }

const unreachable: RequestError = { kind: "unreachable" }

const loadServices = (client: Api) => client.api.services.get()

const callbackURL = () =>
  Platform.OS === "web" ? appUrl("/settings") : Linking.createURL("/settings")

export function ServiceConnections({
  initialOutcome
}: {
  initialOutcome: ConnectionOutcome | null
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const api = useApi()
  const errorMessage = useRequestErrorMessage()
  const services = useRequest(loadServices)
  const [outcome, setOutcome] = useState(initialOutcome)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const describe = (error: RequestError) =>
    error.kind === "status" && error.status === 503
      ? t("connections.notConfigured")
      : errorMessage(error)

  const connect = async (service: ServiceConnection) => {
    setBusy(service.id)
    setFailure(null)
    setOutcome(null)
    const started = await api.api
      .services({ id: service.id })
      .connect.post({ callbackURL: callbackURL() })
      .then(
        ({ data, error }) => (error ? toRequestError(error) : data),
        (): RequestError => unreachable
      )
    if ("kind" in started) {
      setBusy(null)
      setFailure({
        title: t("connections.connectFailed", { name: service.name }),
        body: describe(started)
      })
      return
    }
    if (Platform.OS === "web") {
      window.location.assign(started.url)
      return
    }
    const result = await WebBrowser.openAuthSessionAsync(
      started.url,
      callbackURL()
    )
    setBusy(null)
    setOutcome(
      result.type === "success"
        ? readConnectionOutcomeFromUrl(result.url)
        : { kind: "failed", reason: "cancelled" }
    )
    services.refetch()
  }

  const disconnect = async (service: ServiceConnection) => {
    setBusy(service.id)
    setFailure(null)
    setOutcome(null)
    const error = await api.api
      .services({ id: service.id })
      .delete()
      .then(
        result => (result.error ? toRequestError(result.error) : null),
        (): RequestError => unreachable
      )
    setBusy(null)
    if (error)
      setFailure({
        title: t("connections.disconnectFailed", { name: service.name }),
        body: describe(error)
      })
    services.refetch()
  }

  const nameOf = (id: string) =>
    services.data?.find(service => service.id === id)?.name ?? id

  const oauth = services.data?.filter(service => service.auth === "oauth2")

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Heading level={2}>{t("connections.title")}</Heading>
      <Text style={[ui.body, { color: colors.muted }]}>
        {t("connections.intro")}
      </Text>
      {outcome?.kind === "connected" ? (
        <Alert
          tone="success"
          title={t("connections.connected", {
            name: nameOf(outcome.serviceId)
          })}
        />
      ) : null}
      {outcome?.kind === "failed" ? (
        <Alert tone="error" title={t("connections.failed")}>
          {t(`connections.reasons.${outcome.reason}`)}
        </Alert>
      ) : null}
      {failure ? (
        <Alert tone="error" title={failure.title}>
          {failure.body}
        </Alert>
      ) : null}
      {services.error ? (
        <RequestFailure error={services.error} onRetry={services.refetch} />
      ) : null}
      {services.loading && !services.data ? <Loading /> : null}
      {oauth ? (
        <View role="list">
          {oauth.map((service, index) => (
            <View key={service.id}>
              {index > 0 ? <Divider /> : null}
              <View role="listitem" style={styles.row}>
                <View style={styles.text}>
                  <Text style={[ui.label, { color: colors.text }]}>
                    {service.name}
                  </Text>
                  <Text
                    style={[
                      ui.body,
                      {
                        color: service.connected
                          ? colors.successFg
                          : colors.muted
                      }
                    ]}
                  >
                    {t(
                      service.connected
                        ? "connections.isConnected"
                        : "connections.notConnected"
                    )}
                  </Text>
                </View>
                {service.connected ? (
                  <Button
                    variant="secondary"
                    label={t("connections.disconnect")}
                    accessibleLabel={t("connections.disconnectNamed", {
                      name: service.name
                    })}
                    busy={busy === service.id}
                    disabled={busy !== null}
                    onPress={() => void disconnect(service)}
                  />
                ) : (
                  <Button
                    label={t("connections.connect")}
                    accessibleLabel={t("connections.connectNamed", {
                      name: service.name
                    })}
                    busy={busy === service.id}
                    disabled={busy !== null}
                    onPress={() => void connect(service)}
                  />
                )}
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {oauth?.some(service => service.id === "gmail") &&
      oauth.some(service => service.id === "gcalendar") ? (
        <Text style={[ui.hint, { color: colors.muted }]}>
          {t("connections.googleShared")}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 18, gap: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 14,
    paddingVertical: 10
  },
  text: { flex: 1, minWidth: 160, gap: 4 }
})
