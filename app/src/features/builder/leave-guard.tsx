import { usePreventRemove, useRouter } from "expo-router"
import { useEffect, useId, useState } from "react"
import { useTranslation } from "react-i18next"
import { Modal, StyleSheet, Text, View } from "react-native"

import { ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"
import { Heading } from "@/src/ui/heading"

const linkOf = (event: MouseEvent) =>
  event.target instanceof Element &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey
    ? event.target.closest<HTMLAnchorElement>("a[href]")
    : null

export function useLeaveGuard(dirty: boolean, discard: () => void) {
  const colors = useColors()
  const { t } = useTranslation()
  const router = useRouter()
  const id = useId()
  const [leave, setLeave] = useState<{ go: () => void } | null>(null)
  if (!dirty && leave) setLeave(null)

  const allowLeaving = usePreventRemove(dirty, ({ repeat }) =>
    setLeave({ go: repeat })
  )

  useEffect(() => {
    if (!dirty) return
    const onClick = (event: MouseEvent) => {
      const link = linkOf(event)
      if (!link) return
      event.preventDefault()
      event.stopPropagation()
      setLeave({ go: () => router.navigate(link.pathname) })
    }
    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [dirty, router])

  const stay = () => setLeave(null)
  const confirm = () => {
    setLeave(null)
    discard()
    allowLeaving()
    leave?.go()
  }

  const dialog = leave ? (
    <Modal transparent aria-labelledby={id} onRequestClose={stay}>
      <View style={styles.backdrop}>
        <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
          <View id={id}>
            <Heading level={2}>{t("builder.leave.title")}</Heading>
          </View>
          <Text style={[ui.body, { color: colors.text }]}>
            {t("builder.leave.body")}
          </Text>
          <View style={styles.actions}>
            <Button label={t("builder.leave.stay")} onPress={stay} />
            <Button
              variant="secondary"
              label={t("builder.leave.discard")}
              onPress={confirm}
            />
          </View>
        </View>
      </View>
    </Modal>
  ) : null

  return { allowLeaving, dialog }
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
    backgroundColor: "rgba(0, 0, 0, 0.6)"
  },
  dialog: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 18,
    padding: 20,
    gap: 12
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 4 }
})
