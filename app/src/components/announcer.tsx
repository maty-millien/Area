import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react"
import { StyleSheet, Text, View } from "react-native"

const Announce = createContext<(message: string) => void>(() => {})

// Says what an action changed when the change isn't where focus is, like
// "Step moved to position 2". A polite live region that stays mounted,
// emptied first so the same message twice is read twice.
export function Announcer({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const announce = useCallback((text: string) => {
    setMessage("")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(text), 100)
  }, [])

  return (
    <Announce value={announce}>
      {children}
      <View aria-live="polite" style={styles.hidden}>
        <Text>{message}</Text>
      </View>
    </Announce>
  )
}

export const useAnnounce = () => useContext(Announce)

// Out of sight but still read, like the usual visually-hidden CSS.
const styles = StyleSheet.create({
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    margin: -1,
    overflow: "hidden"
  }
})
