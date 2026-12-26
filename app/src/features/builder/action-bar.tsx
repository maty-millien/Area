import { useId, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import DotIcon from "rn-remixicon/checkbox-blank-circle-fill"
import CheckIcon from "rn-remixicon/checkbox-circle-line"
import WarningIcon from "rn-remixicon/error-warning-line"
import PencilIcon from "rn-remixicon/pencil-line"

import { focusKeys, useBuilder } from "@/src/features/builder/context"
import { issuesAt } from "@/src/features/builder/errors"
import { setName } from "@/src/features/builder/graph"
import { font, ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"

export type SaveStatus =
  | { kind: "draft" | "unsaved" | "saved" | "saving" | "failed" }
  | { kind: "issues"; count: number }

export function NameInput({
  large = false,
  isNew
}: {
  large?: boolean
  isNew: boolean
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const id = useId()
  const { draft, text, issues, register, actions } = useBuilder()
  const [focused, setFocused] = useState(false)
  const [issue] = issuesAt(issues, null, "name")
  const error = issue ? text.issueMessage(issue) : null
  const size = large ? 24 : 20
  const shown = draft.name || t("builder.untitled")
  const width = Math.ceil(shown.length * size * 0.6) + 28

  return (
    <View style={styles.name}>
      <Text
        role="heading"
        aria-level={1}
        style={[ui.hint, { color: colors.muted }]}
      >
        {t(isNew ? "builder.newTitle" : "run.editWorkflow")}
      </Text>
      <View style={styles.nameBox}>
        <TextInput
          ref={register(focusKeys.name)}
          value={draft.name}
          placeholder={t("builder.untitled")}
          placeholderTextColor={colors.muted}
          aria-label={t("builder.workflowName")}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChangeText={name => actions.setDraft(setName(draft, name))}
          style={[
            large ? styles.large : styles.title,
            styles.input,
            { color: colors.text, width },
            focused && { backgroundColor: colors.subtle },
            error && {
              outlineStyle: "solid",
              outlineWidth: 1,
              outlineOffset: -1,
              outlineColor: colors.errorFg
            },
            focused && {
              outlineStyle: "solid",
              outlineWidth: 2,
              outlineOffset: 0,
              outlineColor: colors.secondary
            }
          ]}
        />
        {focused ? null : (
          <PencilIcon width={18} height={18} fill={colors.muted} aria-hidden />
        )}
      </View>
      {error ? (
        <Text id={`${id}-error`} style={[ui.hint, { color: colors.errorFg }]}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

function Status({ status, grow }: { status: SaveStatus; grow: boolean }) {
  const colors = useColors()
  const { t } = useTranslation()
  const label =
    status.kind === "issues"
      ? t("builder.status.issues", { count: status.count })
      : t(`builder.status.${status.kind}`)
  const tone =
    status.kind === "issues" || status.kind === "failed"
      ? colors.errorFg
      : status.kind === "saved"
        ? colors.successFg
        : colors.muted
  const icon = {
    saving: <ActivityIndicator size="small" color={colors.muted} />,
    saved: <CheckIcon width={16} height={16} fill={tone} aria-hidden />,
    unsaved: <DotIcon width={10} height={10} fill={tone} aria-hidden />,
    draft: <DotIcon width={10} height={10} fill={tone} aria-hidden />,
    failed: <WarningIcon width={16} height={16} fill={tone} aria-hidden />,
    issues: <WarningIcon width={16} height={16} fill={tone} aria-hidden />
  }[status.kind]
  return (
    <View style={[styles.status, grow && styles.grow]}>
      {icon}
      <Text
        numberOfLines={2}
        style={[ui.hint, styles.statusText, { color: tone }]}
      >
        {label}
      </Text>
    </View>
  )
}

export function ActionBar({
  placement,
  isNew,
  status,
  dirty,
  saving,
  onSave,
  onCancel
}: {
  placement: "top" | "bottom"
  isNew: boolean
  status: SaveStatus
  dirty: boolean
  saving: boolean
  onSave: () => void
  onCancel: () => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const { bottom } = useSafeAreaInsets()
  const { register } = useBuilder()
  const top = placement === "top"
  return (
    <View
      style={[
        top ? styles.top : styles.bottom,
        {
          backgroundColor: top ? colors.page : colors.surface,
          borderColor: colors.border,
          paddingBottom: top ? 14 : 12 + bottom
        }
      ]}
    >
      <View style={[styles.inner, top && styles.wide]}>
        {top ? <NameInput isNew={isNew} /> : null}
        <Status status={status} grow={!top} />
        <View style={styles.buttons}>
          <Button
            variant="ghost"
            label={t(isNew || dirty ? "builder.cancel" : "builder.back")}
            onPress={onCancel}
          />
          <Button
            ref={register(focusKeys.save)}
            label={t(isNew ? "builder.create" : "builder.save")}
            busy={saving}
            onPress={onSave}
          />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  name: { flex: 1, minWidth: 0, gap: 2 },
  nameBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginLeft: -10
  },
  input: {
    flexShrink: 1,
    minWidth: 120,
    maxWidth: "100%",
    borderRadius: 12,
    paddingHorizontal: 10
  },
  title: { fontFamily: font.bold, fontSize: 20, height: 40 },
  large: { fontFamily: font.bold, fontSize: 24, height: 44 },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
    minWidth: 0
  },
  statusText: { flexShrink: 1 },
  grow: { flex: 1 },
  buttons: { flexDirection: "row", alignItems: "center", gap: 8 },
  top: { borderBottomWidth: 1, paddingTop: 14 },
  bottom: { borderTopWidth: 1, paddingTop: 12 },
  inner: {
    width: "100%",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 18
  },
  wide: { maxWidth: 1156 }
})
