import { useCallback, useEffect, useState } from "react"

import type { Api } from "@/src/api/client"
import { useApi } from "@/src/api/server"
import {
  type EdenError,
  type RequestError,
  toRequestError
} from "@/src/api/types"

type EdenResult<T> = { data: T; error: null } | { data: null; error: EdenError }

type Loader<T> = (api: Api) => Promise<EdenResult<T>>

type Settled<T> = {
  api: Api
  load: Loader<T>
  attempt: number
  data: T | null
  error: RequestError | null
}

const unreachable: RequestError = { kind: "unreachable" }

export const useRequest = <T>(load: Loader<T>) => {
  const api = useApi()
  const [attempt, setAttempt] = useState(0)
  const [settled, setSettled] = useState<Settled<T> | null>(null)

  useEffect(() => {
    let active = true
    const settle = (data: T | null, error: RequestError | null) => {
      if (active) setSettled({ api, load, attempt, data, error })
    }
    load(api).then(
      result =>
        result.error
          ? settle(null, toRequestError(result.error))
          : settle(result.data, null),
      () => settle(null, unreachable)
    )
    return () => {
      active = false
    }
  }, [api, load, attempt])

  const current = settled?.api === api && settled.load === load ? settled : null
  const loading = current?.attempt !== attempt

  const refetch = useCallback(() => setAttempt(count => count + 1), [])

  const setData = useCallback(
    (update: (data: T) => T) =>
      setSettled(previous =>
        previous?.data == null
          ? previous
          : { ...previous, data: update(previous.data) }
      ),
    []
  )

  return {
    data: current?.data ?? null,
    error: loading ? null : (current?.error ?? null),
    loading,
    refetch,
    setData
  }
}
