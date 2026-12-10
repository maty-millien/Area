import { useStore, type WritableAtom } from "better-auth/react"

import { auth } from "./client"

type Session = ReturnType<typeof auth.useSession>

export const useSession = () =>
  useStore(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    auth.$store.atoms.session as WritableAtom<Session>
  )
