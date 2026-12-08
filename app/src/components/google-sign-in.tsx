import { useState } from "react"
import { StyleSheet, Text, View } from "react-native"

import { appUrl, auth, describe, type Failure } from "../api/client"
import { ui, useColors } from "../lib/theme"
import { Button } from "./button"

export function GoogleSignIn({
  onFailure
}: {
  onFailure: (failure: Failure | null) => void
}) {
  const colors = useColors()
  const [busy, setBusy] = useState(false)

  const signIn = async () => {
    setBusy(true)
    const { error } = await auth.signIn.social({
      provider: "google",
      callbackURL: appUrl("/"),
      errorCallbackURL: appUrl("/sign-in")
    })
    setBusy(false)
    onFailure(error && describe(error))
  }

  return (
    <>
      <View style={styles.divider}>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
        <Text style={[ui.body, { color: colors.muted }]}>or</Text>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
      </View>
      <Button
        variant="secondary"
        label="Continue with Google"
        onPress={() => void signIn()}
        busy={busy}
      />
    </>
  )
}

const styles = StyleSheet.create({
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flex: 1, height: 1 }
})
