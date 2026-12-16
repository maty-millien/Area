import { useTranslation } from "react-i18next"
import { Pressable, StyleSheet, Text, View } from "react-native"

import type { Issue } from "../../builder/errors"
import { ui, useColors, useKeyboardFocus } from "../../lib/theme"
import { focusKeys, useBuilder } from "./context"

// Where focus goes for an issue: the field, or the step's type when the
// problem is the step itself.
const targetOf = (issue: Issue) => {
  if (issue.nodeId === null) return focusKeys.name
  return issue.field === null
    ? focusKeys.type(issue.nodeId)
    : focusKeys.field(issue.nodeId, issue.field)
}

function IssueLink({ issue, first }: { issue: Issue; first: boolean }) {
  const colors = useColors()
  const { t } = useTranslation()
  const { draft, text, register, focus } = useBuilder()
  const { focused, ...focusEvents } = useKeyboardFocus()
  const follow = () => focus(targetOf(issue), true)
  return (
    <Pressable
      ref={first ? register(focusKeys.summary) : undefined}
      role="link"
      onPress={follow}
      // react-native-web presses a link-role element on click only, while a
      // link follows on Enter.
      onKeyDown={event => {
        if (event.nativeEvent.key !== "Enter") return
        event.preventDefault()
        follow()
      }}
      {...focusEvents}
      style={[
        styles.link,
        focused && {
          outlineStyle: "solid",
          outlineWidth: 2,
          outlineColor: colors.secondary
        }
      ]}
    >
      <Text style={[ui.label, styles.underline, { color: colors.errorFg }]}>
        {t("builder.issueAt", {
          place: text.issuePlace(draft, issue),
          message: text.issueMessage(issue)
        })}
      </Text>
    </Pressable>
  )
}

// The same broken reference twice in a field is one thing to fix.
export const uniqueIssues = (issues: readonly Issue[]) => [
  ...new Map(
    issues.map(issue => [
      `${issue.nodeId}/${issue.field}/${issue.code}/${JSON.stringify(issue.values)}`,
      issue
    ])
  )
]

// After a refused save, the list of what to fix, each line moving focus to
// its field: the error summary pattern, so a keyboard or screen reader user
// doesn't have to hunt for red fields.
export function IssueSummary({ issues }: { issues: readonly Issue[] }) {
  const colors = useColors()
  const { t } = useTranslation()
  const unique = uniqueIssues(issues)
  if (unique.length === 0) return null
  return (
    <View
      role="alert"
      style={[styles.summary, { backgroundColor: colors.errorBg }]}
    >
      <Text style={[ui.label, { color: colors.errorFg }]}>
        {t("builder.issuesTitle", { count: unique.length })}
      </Text>
      <View role="list" style={styles.list}>
        {unique.map(([key, issue], index) => (
          <View key={key} role="listitem">
            <IssueLink issue={issue} first={index === 0} />
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  summary: { borderRadius: 18, padding: 18, gap: 12 },
  list: { gap: 6 },
  link: { borderRadius: 4, alignSelf: "flex-start", paddingVertical: 2 },
  underline: { textDecorationLine: "underline" }
})
