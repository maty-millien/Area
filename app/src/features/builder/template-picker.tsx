import {
  type ComponentRef,
  Fragment,
  type ReactNode,
  type Ref,
  useEffect,
  useRef,
  useState
} from "react"
import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, type TextInput, View } from "react-native"
import AddIcon from "rn-remixicon/add-line"
import ArrowIcon from "rn-remixicon/arrow-right-s-line"
import CheckIcon from "rn-remixicon/check-line"
import PlugIcon from "rn-remixicon/plug-line"

import type { Catalog } from "@/src/features/builder/catalog"
import { focusKeys, useBuilder } from "@/src/features/builder/context"
import type { Draft } from "@/src/features/builder/graph"
import {
  eventTask,
  frostAlert,
  githubAlert,
  timerReminder
} from "@/src/features/builder/templates"
import { serviceOf } from "@/src/lib/services"
import { font, ui, useColors, useKeyboardFocus } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"
import { Field } from "@/src/ui/field"
import { ServiceIcon } from "@/src/ui/service-icon"

type Input = {
  name: string
  label: string
  hint?: string
  initial: string
  inputMode: "text" | "numeric" | "decimal"
}

type Template = {
  id: string
  title: string
  body: string
  hint: string
  accounts: readonly string[]
  types: readonly string[]
  inputs: readonly Input[]
  build: (name: string, values: Record<string, string>) => Draft
}

const available = (catalog: Catalog, types: readonly string[]) =>
  types.every(type => catalog.actions.has(type) || catalog.reactions.has(type))

const useTemplates = (): Template[] => {
  const { t } = useTranslation()
  const { catalog, text } = useBuilder()
  const service = (id: string) =>
    catalog.services.find(candidate => candidate.id === id)
  const serviceName = (id: string) => {
    const found = service(id)
    return found ? text.labels.service(found) : id
  }
  const channel: Input = {
    name: "channelId",
    label: t("catalog.discord.post_message.params.channelId"),
    initial: "",
    inputMode: "numeric"
  }
  const all: Template[] = [
    {
      id: "frost",
      title: t("builder.templates.frost"),
      body: t("builder.templates.frostBody"),
      hint: t("builder.templates.frostHint"),
      accounts: [],
      types: ["timer.daily", "weather.current", "inbox.notify"],
      inputs: [
        {
          name: "latitude",
          label: t("catalog.weather.current.params.latitude"),
          initial: "48.8566",
          inputMode: "decimal"
        },
        {
          name: "longitude",
          label: t("catalog.weather.current.params.longitude"),
          initial: "2.3522",
          inputMode: "decimal"
        }
      ],
      build: (name, values) =>
        frostAlert(
          name,
          {
            latitude: values.latitude?.trim() ?? "",
            longitude: values.longitude?.trim() ?? ""
          },
          `${t("builder.templates.frostMessage")} {{ weather.temperature }} °C`
        )
    },
    {
      id: "event",
      title: t("builder.templates.event"),
      body: t("builder.templates.eventBody"),
      hint: t("builder.templates.eventHint"),
      accounts: [],
      types: ["ical.event_starts_soon", "inbox.create_task"],
      inputs: [
        {
          name: "url",
          label: t("catalog.ical.event_starts_soon.params.url"),
          hint: t("builder.formats.uri"),
          initial: "",
          inputMode: "text"
        }
      ],
      build: (name, values) =>
        eventTask(
          name,
          values.url?.trim() ?? "",
          `${t("builder.templates.eventMessage")} {{ trigger.title }}`
        )
    },
    {
      id: "timer",
      title: t("builder.templates.timer"),
      body: t("builder.templates.timerBody"),
      hint: t("builder.templates.timerHint"),
      accounts: ["discord"],
      types: ["timer.every_n_minutes", "discord.post_message"],
      inputs: [channel],
      build: (name, values) =>
        timerReminder(name, values.channelId?.trim() ?? "")
    },
    {
      id: "github",
      title: t("builder.templates.github"),
      body: t("builder.templates.githubBody"),
      hint: t("builder.templates.githubHint"),
      accounts: ["github", "discord"],
      types: [
        "github.workflow_run_failed",
        "github.create_issue",
        "discord.post_message"
      ],
      inputs: [
        {
          name: "repository",
          label: t("catalog.github.workflow_run_failed.params.repository"),
          hint: t("catalog.github.workflow_run_failed.hints.repository"),
          initial: "",
          inputMode: "text"
        },
        channel
      ],
      build: (name, values) =>
        githubAlert(
          name,
          values.repository?.trim() ?? "",
          values.channelId?.trim() ?? ""
        )
    }
  ]
  return all
    .filter(template => available(catalog, template.types))
    .map(template =>
      Object.assign(template, {
        accounts: template.accounts.map(serviceName)
      })
    )
}

function Chain({ types }: { types: readonly string[] }) {
  const colors = useColors()
  return (
    <View aria-hidden style={styles.chain}>
      {types.map((type, index) => (
        <Fragment key={type}>
          {index > 0 ? (
            <ArrowIcon width={16} height={16} fill={colors.muted} />
          ) : null}
          <ServiceIcon service={serviceOf(type)} size={32} />
        </Fragment>
      ))}
    </View>
  )
}

function Card({
  ref,
  title,
  body,
  footer,
  top,
  row = false,
  onPress
}: {
  ref?: Ref<ComponentRef<typeof Pressable>>
  title: string
  body: string
  footer?: { label: string; ok: boolean }
  top: ReactNode
  row?: boolean
  onPress: () => void
}) {
  const colors = useColors()
  const [hovered, setHovered] = useState(false)
  const { focused, ...focusEvents } = useKeyboardFocus()
  return (
    <Pressable
      ref={ref}
      role="button"
      onPress={onPress}
      {...focusEvents}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.card,
        row && styles.rowCard,
        { backgroundColor: hovered ? colors.subtle : colors.surface },
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineOffset: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      {top}
      <View style={[styles.text, row && styles.grow]}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Text style={[ui.body, { color: colors.muted }]}>{body}</Text>
      </View>
      {footer ? (
        <View style={styles.footer}>
          {footer.ok ? (
            <CheckIcon
              width={14}
              height={14}
              fill={colors.successFg}
              aria-hidden
            />
          ) : (
            <PlugIcon width={14} height={14} fill={colors.muted} aria-hidden />
          )}
          <Text
            style={[
              ui.hint,
              {
                color: !footer.ok
                  ? colors.muted
                  : hovered
                    ? colors.text
                    : colors.successFg
              }
            ]}
          >
            {footer.label}
          </Text>
        </View>
      ) : null}
    </Pressable>
  )
}

function Setup({
  template,
  onBack
}: {
  template: Template
  onBack: () => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, actions } = useBuilder()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      template.inputs.map(input => [input.name, input.initial])
    )
  )
  const first = useRef<ComponentRef<typeof TextInput>>(null)
  useEffect(() => {
    first.current?.focus()
  }, [])
  const ready = template.inputs.every(
    input => (values[input.name] ?? "").trim() !== ""
  )
  const apply = () => {
    const name = draft.name.trim() || template.title
    actions.setDraft(
      template.build(name, values),
      focusKeys.name,
      template.title
    )
  }
  return (
    <View style={[styles.setup, { backgroundColor: colors.surface }]}>
      <Chain types={template.types} />
      <View style={styles.text}>
        <Text
          role="heading"
          aria-level={2}
          style={[styles.title, { color: colors.text }]}
        >
          {template.title}
        </Text>
        <Text style={[ui.body, { color: colors.muted }]}>{template.body}</Text>
        <Text style={[ui.body, { color: colors.muted }]}>{template.hint}</Text>
      </View>
      {template.inputs.map((input, index) => (
        <Field
          key={input.name}
          ref={index === 0 ? first : undefined}
          label={input.label}
          hint={input.hint}
          value={values[input.name] ?? ""}
          inputMode={input.inputMode}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={value =>
            setValues(previous => ({ ...previous, [input.name]: value }))
          }
        />
      ))}
      <View style={styles.actions}>
        <Button
          variant="secondary"
          label={t("builder.templates.apply")}
          leadingIcon={
            <CheckIcon width={18} height={18} fill={colors.text} aria-hidden />
          }
          disabled={!ready}
          onPress={apply}
        />
        <Button
          variant="ghost"
          label={t("builder.templates.back")}
          onPress={onBack}
        />
      </View>
    </View>
  )
}

export function Templates({ onBlank }: { onBlank: () => void }) {
  const colors = useColors()
  const { t } = useTranslation()
  const templates = useTemplates()
  const { register, focus } = useBuilder()
  const [selected, select] = useState<string | null>(null)
  const template = templates.find(candidate => candidate.id === selected)

  if (template)
    return (
      <Setup
        template={template}
        onBack={() => {
          select(null)
          focus(focusKeys.template(template.id), true)
        }}
      />
    )

  return (
    <View style={styles.gallery}>
      <View style={styles.text}>
        <Text
          role="heading"
          aria-level={2}
          style={[styles.heading, { color: colors.text }]}
        >
          {t("workflows.fromTemplate")}
        </Text>
        <Text style={[ui.body, { color: colors.muted }]}>
          {t("builder.templates.subtitle")}
        </Text>
      </View>
      <View style={styles.grid}>
        {templates.map(item => (
          <Card
            key={item.id}
            ref={register(focusKeys.template(item.id))}
            title={item.title}
            body={item.body}
            top={<Chain types={item.types} />}
            footer={
              item.accounts.length === 0
                ? { label: t("builder.templates.noAccount"), ok: true }
                : {
                    label: t("builder.templates.needs", {
                      services: item.accounts.join(", ")
                    }),
                    ok: false
                  }
            }
            onPress={() => select(item.id)}
          />
        ))}
      </View>
      <Card
        title={t("builder.templates.blank")}
        body={t("builder.templates.blankBody")}
        top={
          <View
            aria-hidden
            style={[styles.blank, { backgroundColor: colors.subtle }]}
          >
            <AddIcon width={20} height={20} fill={colors.secondary} />
          </View>
        }
        row
        onPress={onBlank}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  gallery: { gap: 14 },
  heading: { fontFamily: font.bold, fontSize: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  card: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 400,
    minWidth: 0,
    borderRadius: 18,
    padding: 18,
    gap: 14
  },
  rowCard: { flexDirection: "row", alignItems: "center", flexBasis: "auto" },
  grow: { flex: 1 },
  chain: { flexDirection: "row", alignItems: "center", gap: 6 },
  blank: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center"
  },
  text: { gap: 6 },
  title: { fontFamily: font.bold, fontSize: 16 },
  footer: { flexDirection: "row", alignItems: "center", gap: 6 },
  setup: {
    borderRadius: 18,
    padding: 18,
    gap: 14,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center"
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 }
})
