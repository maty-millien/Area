import { useStore, type WritableAtom } from "better-auth/react"
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react"

import { normalizeServerAddress } from "../lib/server-address"
import { readSetting, storageKeys, writeSetting } from "../lib/storage"
import {
  canChangeServer,
  type Clients,
  createClients,
  defaultServerAddress
} from "./client"

type Server = Clients & {
  address: string
  ready: boolean
  setAddress: (address: string) => Promise<void>
}

type Session = ReturnType<Clients["auth"]["useSession"]>

const ServerContext = createContext<Server | null>(null)

export const ServerProvider = ({ children }: { children: ReactNode }) => {
  const [address, setCurrent] = useState(defaultServerAddress)
  const [ready, setReady] = useState(!canChangeServer)

  useEffect(() => {
    if (!canChangeServer) return
    void readSetting(storageKeys.serverAddress).then(stored => {
      const restored = stored ? normalizeServerAddress(stored) : null
      if (restored) setCurrent(restored)
      setReady(true)
    })
  }, [])

  const setAddress = useCallback(async (next: string) => {
    setCurrent(next)
    await writeSetting(storageKeys.serverAddress, next)
  }, [])

  const clients = useMemo(() => createClients(address), [address])

  const value = useMemo(
    () => ({ ...clients, address, ready, setAddress }),
    [clients, address, ready, setAddress]
  )

  return (
    <ServerContext.Provider value={value}>{children}</ServerContext.Provider>
  )
}

export const useServer = () => {
  const server = useContext(ServerContext)
  if (!server) throw new Error("useServer needs a ServerProvider")
  return server
}

export const useApi = () => useServer().api

export const useAuth = () => useServer().auth

export const useSession = () =>
  useStore(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    useAuth().$store.atoms.session as WritableAtom<Session>
  )
