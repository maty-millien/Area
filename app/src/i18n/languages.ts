export const languages = ["en", "fr"] as const

export type Language = (typeof languages)[number]

export const isLanguage = (value: unknown): value is Language =>
  languages.some(language => language === value)

export const pickLanguage = (
  candidates: readonly (string | null | undefined)[]
): Language => candidates.find(isLanguage) ?? "en"
