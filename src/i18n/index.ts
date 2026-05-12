import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Localization from "expo-localization";
import sv from "./locales/sv.json";
import en from "./locales/en.json";

export type Language = "sv" | "en";
export const LANGUAGE_KEY = "@bio_language";

export const LANGUAGES: { code: Language; label: string; flag: string }[] = [
  { code: "sv", label: "Svenska", flag: "🇸🇪" },
  { code: "en", label: "English", flag: "🇬🇧" },
];

async function getStoredLanguage(): Promise<Language> {
  try {
    const stored = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (stored === "sv" || stored === "en") return stored;
  } catch {}
  const deviceLocale = Localization.getLocales()[0]?.languageCode ?? "sv";
  return deviceLocale.startsWith("sv") ? "sv" : "en";
}

export async function initI18n(): Promise<void> {
  const language = await getStoredLanguage();
  await i18n.use(initReactI18next).init({
    resources: { sv: { translation: sv }, en: { translation: en } },
    lng: language,
    fallbackLng: "sv",
    interpolation: { escapeValue: false },
  });
}

export async function changeLanguage(lang: Language): Promise<void> {
  await AsyncStorage.setItem(LANGUAGE_KEY, lang);
  await i18n.changeLanguage(lang);
}

export default i18n;
