import { useStore, type WritableAtom } from "better-auth/react"

import type { Clients } from "./client"
import { useAuth } from "./server"

type Session = ReturnType<Clients["auth"]["useSession"]>

export const useSession = () =>
  useStore(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    useAuth().$store.atoms.session as WritableAtom<Session>
  )
