import { getLocales } from "expo-localization"
import { createInstance } from "i18next"
import { initReactI18next } from "react-i18next"
import { Platform } from "react-native"

import { readSetting, storageKeys, writeSetting } from "../lib/storage"
import { type Language, pickLanguage } from "./languages"
import en from "./locales/en.json"
import frJson from "./locales/fr.json"

const fr: typeof en = frJson

export const i18n = createInstance()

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
