import { useState } from "react"
import { useTranslation } from "react-i18next"
import { StyleSheet, Text, View } from "react-native"

import { githubAlert, timerReminder } from "../../builder/templates"
import { ui, useColors } from "../../lib/theme"
import { Button } from "../button"
import { Field } from "../field"
import { focusKeys, useBuilder } from "./context"

export function Templates() {
  const { t } = useTranslation()
  const colors = useColors()
  const { actions, catalog } = useBuilder()
  const [selected, select] = useState<"timer" | "github" | null>(null)
  const [channel, setChannel] = useState("")
  const [repo, setRepo] = useState("")
  const timer = catalog.actions.has("timer.every_n_minutes")
  const github =
    catalog.actions.has("github.workflow_run_failed") &&
    catalog.reactions.has("github.create_issue")
  if (!catalog.reactions.has("discord.post_message") || !(timer || github))
    return null

  if (!selected)
    return (
      <View style={styles.row}>
        <Text style={[ui.label, { color: colors.muted }]}>
          {t("builder.templates.title")}
        </Text>
        {timer ? (
          <Button
            variant="secondary"
            label={t("builder.templates.timer")}
            onPress={() => select("timer")}
          />
        ) : null}
        {github ? (
          <Button
            variant="secondary"
            label={t("builder.templates.github")}
            onPress={() => select("github")}
          />
        ) : null}
      </View>
    )

  const name = t(`builder.templates.${selected}`)
  const apply = () => {
    const draft =
      selected === "github"
        ? githubAlert(name, repo.trim(), channel.trim())
        : timerReminder(name, channel.trim())
    actions.setDraft(draft, focusKeys.name, name)
  }
  return (
    <View style={[styles.form, { backgroundColor: colors.surface }]}>
      <Text style={[ui.label, { color: colors.text }]}>{name}</Text>
      <Text style={[ui.body, { color: colors.muted }]}>
        {selected === "github"
          ? t("builder.templates.githubHint")
          : t("builder.templates.timerHint")}
      </Text>
      {selected === "github" ? (
        <Field
          label={t("catalog.github.workflow_run_failed.params.repository")}
          hint={t("catalog.github.workflow_run_failed.hints.repository")}
          value={repo}
          onChangeText={setRepo}
          autoCapitalize="none"
          autoCorrect={false}
        />
      ) : null}
      <Field
        label={t("catalog.discord.post_message.params.channelId")}
        value={channel}
        onChangeText={setChannel}
        inputMode="numeric"
      />
      <View style={styles.row}>
        <Button
          label={t("builder.templates.apply")}
          onPress={apply}
          disabled={!channel.trim() || (selected === "github" && !repo.trim())}
        />
        <Button
          variant="ghost"
          label={t("builder.cancel")}
          onPress={() => select(null)}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12
  },
  form: { padding: 18, borderRadius: 18, gap: 12 }
})
