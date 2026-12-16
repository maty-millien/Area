import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState
} from "react"
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  View
} from "react-native"

const Announce = createContext<(message: string) => void>(() => {})

// Says what an action changed when the change isn't where focus is, like
// "Step moved to position 2". On the web, a polite live region that stays
// mounted, emptied first so the same message twice is read twice. On mobile,
// the platform's own announcement.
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
    if (Platform.OS !== "web") {
      AccessibilityInfo.announceForAccessibility(text)
      return
    }
    setMessage("")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(text), 100)
  }, [])

  return (
    <Announce value={announce}>
      {children}
      {Platform.OS === "web" ? (
        <View aria-live="polite" style={styles.hidden}>
          <Text>{message}</Text>
        </View>
      ) : null}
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
