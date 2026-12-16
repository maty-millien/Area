import { usePathname } from "expo-router"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef
} from "react"

import type { Api } from "../api/client"
import { useRequest } from "../api/use-request"

const InboxCount = createContext(0)

export function InboxCountProvider({
  signedIn,
  children
}: {
  signedIn: boolean
  children: ReactNode
}) {
  const pathname = usePathname()
  const load = useCallback(
    async (client: Api) =>
      signedIn ? client.api.inbox.get() : { data: [], error: null },
    [signedIn]
  )
  const { data, refetch } = useRequest<{ id: string }[]>(load)
  const shown = useRef(pathname)

  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    refetch()
  }, [pathname, refetch])

  return (
    <InboxCount.Provider value={data?.length ?? 0}>
      {children}
    </InboxCount.Provider>
  )
}

export const useInboxCount = () => useContext(InboxCount)
