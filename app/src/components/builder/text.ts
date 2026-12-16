import { useTranslation } from "react-i18next"

import {
  type Catalog,
  catalogLabels,
  findType,
  type NodeKind,
  type Translate
} from "../../builder/catalog"
import type { Issue } from "../../builder/errors"
import type { Draft } from "../../builder/graph"
import { pickerGroups } from "../../builder/picker"
import { type NodePlace, placeOf } from "../../builder/places"
import type { ScopeEntry } from "../../builder/scope"

// The builder's words: catalog labels with their translation, step names that
// follow the list, and issue messages. Catalog texts are looked up in the
// current language, then in English, then taken from about.json.
export const useBuilderText = (catalog: Catalog) => {
  const { t, i18n } = useTranslation()

  const translate: Translate = key => {
    for (const language of [i18n.language, "en"]) {
      const value: unknown = i18n.getResource(language, "translation", key)
      if (typeof value === "string") return value
    }
  }
  const labels = catalogLabels(translate)

  const typeLabel = (kind: NodeKind, id: string) => {
    const entry = findType(catalog, kind, id)
    if (entry) return labels.type(entry.type)
    return id === "" ? t("builder.notChosen") : id
  }

  const placeName = (place: NodePlace) => {
    if (place.kind === "trigger") return t("builder.trigger")
    if (place.kind === "condition") return t("builder.condition")
    return place.list === "steps"
      ? t("builder.stepName", { number: place.number })
      : t("builder.branchStepName", {
          branch: t(`builder.branches.${place.list}`),
          number: place.number
        })
  }

  const nodeName = (draft: Draft, nodeId: string) => {
    const place = placeOf(draft, nodeId)
    return place ? placeName(place) : nodeId
  }

  const nodeTypeOf = (draft: Draft, nodeId: string) => {
    if (nodeId === "trigger")
      return findType(catalog, "action", draft.trigger.type)
    const node = [
      ...draft.steps,
      ...(draft.condition?.ifTrue ?? []),
      ...(draft.condition?.ifFalse ?? [])
    ].find(candidate => candidate.id === nodeId)
    return node ? findType(catalog, "reaction", node.type) : undefined
  }

  const fieldLabel = (draft: Draft, nodeId: string, field: string) => {
    if (nodeId === "condition")
      return field === "left" ? t("builder.left") : t("builder.right")
    const entry = nodeTypeOf(draft, nodeId)
    return entry ? labels.param(entry.type, field) : field
  }

  const issueMessage = (issue: Issue) =>
    t(`builder.issues.${issue.code}`, issue.values)

  const issuePlace = (draft: Draft, issue: Issue) => {
    if (issue.nodeId === null) return t("builder.workflowName")
    const step = nodeName(draft, issue.nodeId)
    return issue.field === null
      ? step
      : t("builder.fieldOf", {
          step,
          field: fieldLabel(draft, issue.nodeId, issue.field)
        })
  }

  const scopeGroups = (draft: Draft, scope: readonly ScopeEntry[]) =>
    pickerGroups(scope, catalog, labels, entry =>
      t("builder.stepTitle", {
        step: nodeName(draft, entry.nodeId),
        type: typeLabel(entry.kind, entry.type)
      })
    )

  return {
    labels,
    typeLabel,
    nodeName,
    fieldLabel,
    issueMessage,
    issuePlace,
    scopeGroups
  }
}

export type BuilderText = ReturnType<typeof useBuilderText>
