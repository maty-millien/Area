import { getLocales } from "expo-localization"
import { createInstance } from "i18next"
import { initReactI18next } from "react-i18next"
import { Platform } from "react-native"

import { type Language, pickLanguage } from "@/src/i18n/languages"
import en from "@/src/i18n/locales/en.json"
import frJson from "@/src/i18n/locales/fr.json"
import { readSetting, storageKeys, writeSetting } from "@/src/lib/storage"

const fr: typeof en = frJson

const i18n = createInstance()

i18n.on("languageChanged", language => {
  if (Platform.OS === "web") document.documentElement.lang = language
})

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fr: { translation: fr } },
  lng: pickLanguage(getLocales().map(locale => locale.languageCode)),
  fallbackLng: "en",
  interpolation: { escapeValue: false }
})

export const restoreLanguage = async () => {
  const stored = await readSetting(storageKeys.language)
  if (stored) await i18n.changeLanguage(pickLanguage([stored]))
}

export const changeLanguage = async (language: Language) => {
  await i18n.changeLanguage(language)
  await writeSetting(storageKeys.language, language)
}
