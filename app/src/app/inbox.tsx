import { type ComponentRef, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { type Pressable, StyleSheet, Text, View } from "react-native"
import TasksIcon from "rn-remixicon/checkbox-circle-line"
import InboxIcon from "rn-remixicon/inbox-2-line"
import BellIcon from "rn-remixicon/notification-off-line"
import RefreshIcon from "rn-remixicon/refresh-line"

import type { Api } from "@/src/api/client"
import { useApi } from "@/src/api/server"
import {
  type EdenError,
  type RequestError,
  toRequestError
} from "@/src/api/types"
import { useRequest } from "@/src/api/use-request"
import { dayName, groupByDay } from "@/src/features/inbox/days"
import { type InboxEntry, InboxItem } from "@/src/features/inbox/item"
import { ui, useColors } from "@/src/lib/theme"
import { useAnnounce } from "@/src/ui/announcer"
import { Button } from "@/src/ui/button"
import { EmptyState } from "@/src/ui/empty-state"
import { PageHeader } from "@/src/ui/page-header"
import { Screen } from "@/src/ui/screen"
import { Segmented } from "@/src/ui/segmented"
import { Loading, RequestFailure } from "@/src/ui/status"

type Filter = "tasks" | "notifications" | "all"

const load = (client: Api) => client.api.inbox.get()

const newestFirst = (a: InboxEntry, b: InboxEntry) =>
  b.createdAt.localeCompare(a.createdAt)

type Control = ComponentRef<typeof Pressable>

const empties = {
  tasks: TasksIcon,
  notifications: BellIcon,
  all: InboxIcon
}

export default function Inbox() {
  const { t, i18n } = useTranslation()
  const colors = useColors()
  const api = useApi()
  const items = useRequest(load)
  const [filter, setFilter] = useState<Filter>("all")
  const [failure, setFailure] = useState<RequestError | null>(null)
  const announce = useAnnounce()
  const refreshButton = useRef<Control>(null)
  const controls = useRef(new Map<string, Control>())

  const restore = (removed: InboxEntry[]) =>
    items.setData(list =>
      [...list, ...removed.filter(item => !list.includes(item))].toSorted(
        newestFirst
      )
    )

  const moveFocus = (removed: InboxEntry[]) => {
    const index = shown.findIndex(item => removed.includes(item))
    const rest = shown.filter(item => !removed.includes(item))
    const next = rest[Math.min(index, rest.length - 1)]
    ;(next ? controls.current.get(next.id) : refreshButton.current)?.focus()
  }

  const settle = async (
    removed: InboxEntry[],
    done: string,
    request: () => Promise<{ error: EdenError | null }>
  ) => {
    setFailure(null)
    moveFocus(removed)
    announce(done)
    items.setData(list => list.filter(item => !removed.includes(item)))
    try {
      const { error } = await request()
      if (error) {
        setFailure(toRequestError(error))
        restore(removed)
      }
    } catch {
      setFailure({ kind: "unreachable" })
      restore(removed)
    }
  }

  const remove = (item: InboxEntry) =>
    void settle(
      [item],
      t(item.task ? "inbox.completed" : "inbox.dismissed", {
        message: item.message
      }),
      () => api.api.inbox({ id: item.id }).delete()
    )

  const list = items.data ?? []
  const tasks = list.filter(item => item.task)
  const notifications = list.filter(item => !item.task)

  const dismissAll = () =>
    void settle(
      notifications,
      t("inbox.dismissedAll", { count: notifications.length }),
      () => api.api.inbox.delete()
    )

  const refresh = () => {
    setFailure(null)
    items.refetch()
  }

  const shown =
    filter === "tasks"
      ? tasks
      : filter === "notifications"
        ? notifications
        : list
  const days = groupByDay(shown)
  const words = { today: t("inbox.today"), yesterday: t("inbox.yesterday") }
  const error = failure ?? items.error
  const title = t("inbox.title")

  return (
    <Screen
      title={title}
      refresh={{
        refreshing: items.loading && items.data !== null,
        onRefresh: refresh
      }}
    >
      <PageHeader
        title={title}
        subtitle={
          items.data
            ? list.length === 0
              ? t("inbox.allClear")
              : t("inbox.summary", {
                  tasks: t("inbox.tasksCount", { count: tasks.length }),
                  notifications: t("inbox.notificationsCount", {
                    count: notifications.length
                  })
                })
            : undefined
        }
        actions={
          <Button
            ref={refreshButton}
            variant="ghost"
            icon={RefreshIcon}
            label={t("common.refresh")}
            busy={items.loading}
            onPress={refresh}
          />
        }
      />
      <View style={styles.toolbar}>
        <Segmented
          label={t("inbox.filter")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "tasks", label: t("inbox.filters.tasks") },
            { value: "notifications", label: t("inbox.filters.notifications") },
            { value: "all", label: t("inbox.filters.all") }
          ]}
        />
        {filter !== "tasks" && notifications.length > 1 ? (
          <Button
            variant="ghost"
            label={t("inbox.dismissAll")}
            accessibleLabel={t("inbox.dismissAllNamed", {
              count: notifications.length
            })}
            onPress={dismissAll}
          />
        ) : null}
      </View>
      {error ? <RequestFailure error={error} onRetry={refresh} /> : null}
      {items.loading && !items.data ? <Loading /> : null}
      {items.data && shown.length === 0 ? (
        <EmptyState
          icon={empties[filter]}
          title={t(`inbox.empty.${filter}.title`)}
          body={t(`inbox.empty.${filter}.body`)}
        />
      ) : null}
      {days.map(day => (
        <View key={day.key} style={styles.day}>
          <Text
            role="heading"
            aria-level={2}
            style={[ui.hint, styles.dayName, { color: colors.muted }]}
          >
            {dayName(day.date, i18n.language, words)}
          </Text>
          <View
            role="list"
            style={[styles.card, { backgroundColor: colors.surface }]}
          >
            {day.items.map((item, index) => (
              <View key={item.id}>
                {index > 0 ? <Divider /> : null}
                <InboxItem
                  ref={control => {
                    if (control) controls.current.set(item.id, control)
                    else controls.current.delete(item.id)
                  }}
                  item={item}
                  onRemove={() => remove(item)}
                />
              </View>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  )
}

function Divider() {
  const colors = useColors()
  return <View style={[styles.divider, { backgroundColor: colors.border }]} />
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  day: { gap: 8, marginTop: 6 },
  dayName: { textTransform: "uppercase", letterSpacing: 0.6, paddingLeft: 4 },
  card: { borderRadius: 18, paddingHorizontal: 10, paddingVertical: 4 },
  divider: { height: 1, marginVertical: 4 }
})
