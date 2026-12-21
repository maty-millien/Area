import { type ComponentRef, type Ref, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  type KeyDownEvent,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native"
import EmptyCircleIcon from "rn-remixicon/checkbox-blank-circle-line"
import CheckedCircleIcon from "rn-remixicon/checkbox-circle-fill"
import CircleIcon from "rn-remixicon/checkbox-circle-line"
import CloseIcon from "rn-remixicon/close-line"
import BellIcon from "rn-remixicon/notification-3-line"

import { formatDateTime, formatRelative } from "@/src/lib/format"
import { ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"

export type InboxEntry = {
  id: string
  message: string
  task: boolean
  createdAt: string
}

type Control = Ref<ComponentRef<typeof Pressable>>

function TaskCheck({
  ref,
  message,
  onPress
}: {
  ref?: Control
  message: string
  onPress: () => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const [hovered, setHovered] = useState(false)
  const [done, setDone] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  const Icon = done ? CheckedCircleIcon : hovered ? CircleIcon : EmptyCircleIcon
  const complete = () => {
    setDone(true)
    onPress()
  }
  const onKeyDown = (event: KeyDownEvent) => {
    const { key } = event.nativeEvent
    if (done || (key !== " " && key !== "Spacebar")) return
    event.preventDefault()
    complete()
  }
  return (
    <Pressable
      ref={ref}
      role="checkbox"
      aria-checked={done}
      aria-label={t("inbox.completeNamed", { message })}
      disabled={done}
      onPress={complete}
      onKeyDown={onKeyDown}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      {...focusEvents}
      style={[
        styles.target,
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <Icon
        width={24}
        height={24}
        fill={done || hovered ? colors.accent : colors.muted}
        aria-hidden
      />
    </Pressable>
  )
}

export function InboxItem({
  ref,
  item,
  onRemove
}: {
  ref?: Control
  item: InboxEntry
  onRemove: () => void
}) {
  const colors = useColors()
  const { t, i18n } = useTranslation()
  return (
    <View role="listitem" style={styles.row}>
      {item.task ? (
        <TaskCheck ref={ref} message={item.message} onPress={onRemove} />
      ) : (
        <View style={styles.target}>
          <View
            aria-hidden
            style={[styles.bell, { backgroundColor: colors.subtle }]}
          >
            <BellIcon width={16} height={16} fill={colors.muted} />
          </View>
        </View>
      )}
      <View style={styles.text}>
        <Text style={[ui.body, styles.message, { color: colors.text }]}>
          {item.message}
        </Text>
        <Text
          aria-label={formatDateTime(item.createdAt, i18n.language)}
          style={[ui.hint, { color: colors.muted }]}
        >
          {t(item.task ? "inbox.taskMeta" : "inbox.notificationMeta", {
            time: formatRelative(item.createdAt, i18n.language)
          })}
        </Text>
      </View>
      {item.task ? null : (
        <Button
          ref={ref}
          variant="ghost"
          icon={CloseIcon}
          label={t("inbox.dismiss")}
          accessibleLabel={t("inbox.dismissNamed", { message: item.message })}
          onPress={onRemove}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    minHeight: 60
  },
  target: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center"
  },
  bell: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  text: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 6 },
  message: { fontSize: 15, lineHeight: 21 }
})
