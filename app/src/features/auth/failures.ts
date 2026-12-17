import { useTranslation } from "react-i18next"

export type Failure = {
  field?: "name" | "email" | "password"
  title: string
  body?: string
  resend?: boolean
}

export const useDescribeFailure = () => {
  const { t } = useTranslation()
  const failures: Record<string, Failure> = {
    INVALID_EMAIL: { field: "email", title: t("auth.failure.invalidEmail") },
    PASSWORD_TOO_SHORT: {
      field: "password",
      title: t("auth.failure.passwordTooShort")
    },
    PASSWORD_TOO_LONG: {
      field: "password",
      title: t("auth.failure.passwordTooLong")
    },
    INVALID_EMAIL_OR_PASSWORD: { title: t("auth.failure.wrongCredentials") },
    EMAIL_NOT_VERIFIED: {
      title: t("auth.failure.emailNotVerified"),
      body: t("auth.failure.emailNotVerifiedBody"),
      resend: true
    },
    PROVIDER_NOT_FOUND: { title: t("auth.failure.googleMissing") },
    account_not_linked: {
      title: t("auth.failure.googleFailed"),
      body: t("auth.failure.googleNotLinkedBody")
    }
  }
  return (error: { code?: string; message?: string }): Failure =>
    failures[error.code ?? ""] ?? {
      title: t("auth.failure.unknown"),
      body: error.message ?? t("auth.failure.unknownBody")
    }
}
