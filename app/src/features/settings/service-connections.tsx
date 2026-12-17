import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Platform, StyleSheet, Text, View } from "react-native"
import CheckIcon from "rn-remixicon/check-line"

import { type Api, appUrl } from "@/src/api/client"
import { useApi } from "@/src/api/server"
import { type RequestError, toRequestError } from "@/src/api/types"
import { useRequest } from "@/src/api/use-request"
import {
  type ConnectionOutcome,
  groupServices,
  readConnectionOutcomeFromUrl,
  type ServiceGroup
} from "@/src/features/settings/connections"
import { SettingsSection } from "@/src/features/settings/section"
import { ui, useColors } from "@/src/lib/theme"
import { Alert } from "@/src/ui/alert"
import { Button } from "@/src/ui/button"
import { ServiceIcon } from "@/src/ui/service-icon"
import {
  Loading,
  RequestFailure,
  useRequestErrorMessage
} from "@/src/ui/status"

type ServiceConnection = NonNullable<
  Awaited<ReturnType<Api["api"]["services"]["get"]>>["data"]
>[number]

type Group = ServiceGroup<ServiceConnection>

type Failure = { title: string; body: string }

const unreachable: RequestError = { kind: "unreachable" }

const loadServices = (client: Api) => client.api.services.get()

const callbackURL = () =>
  Platform.OS === "web" ? appUrl("/settings") : Linking.createURL("/settings")

function StatusPill({ connected }: { connected: boolean }) {
  const colors = useColors()
  const { t } = useTranslation()
  const [bg, fg] = connected
    ? [colors.successBg, colors.successFg]
    : [colors.subtle, colors.muted]
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {connected ? (
        <CheckIcon width={14} height={14} fill={fg} aria-hidden />
      ) : (
        <View aria-hidden style={[styles.dot, { borderColor: fg }]} />
      )}
      <Text style={[ui.hint, { color: fg }]}>
        {t(connected ? "connections.isConnected" : "connections.notConnected")}
      </Text>
    </View>
  )
}

function ServiceTile({
  group,
  name,
  busy,
  disabled,
  onConnect,
  onDisconnect
}: {
  group: Group
  name: string
  busy: boolean
  disabled: boolean
  onConnect: () => void
  onDisconnect: () => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const connected = group.services.every(service => service.connected)
  const abouts: Record<string, string> = {
    google: t("connections.about.google"),
    github: t("connections.about.github"),
    discord: t("connections.about.discord")
  }
  const about = abouts[group.id] ?? t("connections.aboutDefault", { name })
  return (
    <View
      role="listitem"
      style={[styles.tile, { backgroundColor: colors.surface }]}
    >
      <View style={styles.top}>
        <View style={styles.icons}>
          {group.services.map((service, index) => (
            <View
              key={service.id}
              style={[
                styles.ring,
                index > 0 && styles.overlap,
                { borderColor: colors.surface }
              ]}
            >
              <ServiceIcon service={service.id} size={40} />
            </View>
          ))}
        </View>
        <View style={styles.name}>
          <Text style={[ui.label, styles.title, { color: colors.text }]}>
            {name}
          </Text>
          <StatusPill connected={connected} />
        </View>
      </View>
      <Text style={[ui.body, styles.about, { color: colors.muted }]}>
        {about}
      </Text>
      <View style={styles.actions}>
        {connected ? (
          <Button
            variant="ghost"
            label={t("connections.disconnect")}
            accessibleLabel={t("connections.disconnectNamed", { name })}
            busy={busy}
            disabled={disabled}
            onPress={onDisconnect}
          />
        ) : (
          <Button
            variant="secondary"
            label={t("connections.connect")}
            accessibleLabel={t("connections.connectNamed", { name })}
            busy={busy}
            disabled={disabled}
            onPress={onConnect}
          />
        )}
      </View>
    </View>
  )
}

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

  const serviceName = (service: ServiceConnection) =>
    t(`catalog.${service.id}.name`, { defaultValue: service.name })

  const groupName = (group: Group) =>
    group.id === "google"
      ? t("connections.google")
      : group.services[0]
        ? serviceName(group.services[0])
        : group.id

  const describe = (error: RequestError) =>
    error.kind === "status" && error.status === 503
      ? t("connections.notConfigured")
      : errorMessage(error)

  const connect = async (group: Group) => {
    const [service] = group.services
    if (!service) return
    const name = groupName(group)
    setBusy(group.id)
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
        title: t("connections.connectFailed", { name }),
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

  const disconnect = async (group: Group) => {
    const [service] = group.services
    if (!service) return
    setBusy(group.id)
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
        title: t("connections.disconnectFailed", { name: groupName(group) }),
        body: describe(error)
      })
    services.refetch()
  }

  const groups = groupServices(
    services.data?.filter(service => service.auth === "oauth2") ?? []
  )
  const builtIn = services.data?.filter(service => service.auth === "none")

  const nameOf = (id: string) => {
    const group = groups.find(candidate =>
      candidate.services.some(service => service.id === id)
    )
    return group ? groupName(group) : id
  }

  return (
    <SettingsSection
      title={t("connections.title")}
      intro={t("connections.intro")}
    >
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
      {groups.length > 0 ? (
        <View role="list" style={styles.grid}>
          {groups.map(group => (
            <ServiceTile
              key={group.id}
              group={group}
              name={groupName(group)}
              busy={busy === group.id}
              disabled={busy !== null}
              onConnect={() => void connect(group)}
              onDisconnect={() => void disconnect(group)}
            />
          ))}
        </View>
      ) : null}
      {builtIn && builtIn.length > 0 ? (
        <View style={styles.builtIn}>
          <View style={styles.builtInIcons}>
            {builtIn.map(service => (
              <ServiceIcon key={service.id} service={service.id} size={24} />
            ))}
          </View>
          <Text style={[ui.body, styles.builtInText, { color: colors.muted }]}>
            {t("connections.builtIn", {
              names: builtIn.map(serviceName).join(", ")
            })}
          </Text>
        </View>
      ) : null}
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: 200,
    borderRadius: 18,
    padding: 16,
    gap: 12
  },
  top: { flexDirection: "row", alignItems: "center", gap: 10, marginLeft: -4 },
  icons: { flexDirection: "row" },
  ring: { borderWidth: 4, borderRadius: 16 },
  overlap: { marginLeft: -22 },
  name: { flex: 1, minWidth: 0, gap: 6, alignItems: "flex-start" },
  title: { fontSize: 15 },
  about: { flexGrow: 1 },
  actions: { flexDirection: "row" },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8
  },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5 },
  builtIn: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 4
  },
  builtInIcons: { flexDirection: "row", gap: 4 },
  builtInText: { flex: 1, minWidth: 200 }
})
