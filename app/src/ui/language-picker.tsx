import { useTranslation } from "react-i18next"

import { changeLanguage } from "@/src/i18n"
import { languages, pickLanguage } from "@/src/i18n/languages"
import { Segmented } from "@/src/ui/segmented"

export function LanguagePicker() {
  const { t, i18n } = useTranslation()
  return (
    <Segmented
      label={t("settings.language")}
      value={pickLanguage([i18n.language])}
      options={languages.map(language => ({
        value: language,
        label: t(`languages.${language}`),
        lang: language
      }))}
      onChange={language => void changeLanguage(language)}
    />
  )
}
