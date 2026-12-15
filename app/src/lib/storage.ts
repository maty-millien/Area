import AsyncStorage from "@react-native-async-storage/async-storage"

export const storageKeys = {
  serverAddress: "area.serverAddress",
  language: "area.language"
} as const

type StorageKey = (typeof storageKeys)[keyof typeof storageKeys]

export const readSetting = async (key: StorageKey) => {
  try {
    return await AsyncStorage.getItem(key)
  } catch {
    return null
  }
}

export const writeSetting = async (key: StorageKey, value: string) => {
  try {
    await AsyncStorage.setItem(key, value)
  } catch {}
}
