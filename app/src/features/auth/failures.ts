import type { ParseKeys } from "i18next"

export type Failure = {
  field?: "name" | "email" | "password"
  title: ParseKeys
  body?: ParseKeys
}

const invalidEmail: Failure = {
  field: "email",
  title: "auth.failure.invalidEmail"
}

const failures: Record<string, Failure> = {
  INVALID_EMAIL: invalidEmail,
  VALIDATION_ERROR: invalidEmail,
  PASSWORD_TOO_SHORT: {
    field: "password",
    title: "auth.failure.passwordTooShort"
  },
  PASSWORD_TOO_LONG: {
    field: "password",
    title: "auth.failure.passwordTooLong"
  },
  INVALID_EMAIL_OR_PASSWORD: { title: "auth.failure.wrongCredentials" },
  PROVIDER_NOT_FOUND: { title: "auth.failure.googleMissing" },
  account_not_linked: {
    title: "auth.failure.googleFailed",
    body: "auth.failure.googleNotLinkedBody"
  }
}

export const describeFailure = (
  { code, status }: { code?: string; status?: number },
  body: ParseKeys = "auth.failure.unknownBody"
): Failure =>
  failures[code ?? ""] ??
  (status === 429
    ? { title: "auth.slowDown" }
    : { title: "auth.failure.unknown", body })
