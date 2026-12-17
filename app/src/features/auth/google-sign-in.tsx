import { useState } from "react"
import { useTranslation } from "react-i18next"
import { Image, StyleSheet, Text, View } from "react-native"

import googleLogo from "@/assets/google-g.webp"
import { appUrl } from "@/src/api/client"
import { useAuth } from "@/src/api/server"
import { type Failure, useDescribeFailure } from "@/src/features/auth/failures"
import { ui, useColors } from "@/src/lib/theme"
import { Button } from "@/src/ui/button"

export function GoogleSignIn({
  onFailure
}: {
  onFailure: (failure: Failure | null) => void
}) {
  const colors = useColors()
  const { t } = useTranslation()
  const auth = useAuth()
  const describe = useDescribeFailure()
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
        <Text style={[ui.body, { color: colors.muted }]}>{t("auth.or")}</Text>
        <View style={[styles.line, { backgroundColor: colors.border }]} />
      </View>
      <Button
        variant="secondary"
        label={t("auth.google")}
        leadingIcon={<Image source={googleLogo} style={styles.logo} alt="" />}
        onPress={() => void signIn()}
        busy={busy}
      />
    </>
  )
}

const styles = StyleSheet.create({
  divider: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flex: 1, height: 1 },
  logo: { width: 22, height: 22 }
})
