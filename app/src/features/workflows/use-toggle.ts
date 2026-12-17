import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"

import { useApi } from "../../api/server"
import { toRequestError } from "../../api/types"
import { useRequestErrorMessage } from "../../ui/status"

type Failure = { title: string; reason: string }

export const useWorkflowToggle = (
  apply: (id: string, enabled: boolean) => void
) => {
  const { t } = useTranslation()
  const api = useApi()
  const errorMessage = useRequestErrorMessage()
  const pending = useRef(new Set<string>())
  const [failure, setFailure] = useState<Failure | null>(null)

  const toggle = async (
    workflow: { id: string; name: string },
    enabled: boolean
  ) => {
    if (pending.current.has(workflow.id)) return
    pending.current.add(workflow.id)
    setFailure(null)
    apply(workflow.id, enabled)
    const reason = await api.api
      .workflows({ id: workflow.id })
      .patch({ enabled })
      .then(
        ({ error }) => (error ? errorMessage(toRequestError(error)) : null),
        () => errorMessage({ kind: "unreachable" })
      )
    if (reason) {
      apply(workflow.id, !enabled)
      setFailure({
        title: t("workflows.toggleFailed", { name: workflow.name }),
        reason
      })
    }
    pending.current.delete(workflow.id)
  }

  return { toggle, failure }
}
