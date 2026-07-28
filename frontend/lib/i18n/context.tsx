"use client";
import { createContext, useContext, useState, useEffect } from "react";
import { en } from "./translations/en";
import { hy } from "./translations/hy";
import { ru } from "./translations/ru";

// "hy" is Armenian. This was previously "am", which is the ISO 639-1 code for
// Amharic — almost certainly borrowed from the .am ccTLD. The switcher label
// was already the correct "ՀՅ"; only the code was wrong.
export type Lang = "hy" | "en" | "ru";
const TRANSLATIONS = { hy, en, ru };
const LANGS: Lang[] = ["hy", "en", "ru"];
const STORAGE_KEY = "inai_lang";

type NestedValue = string | { [key: string]: NestedValue };

function getNestedValue(obj: Record<string, NestedValue>, keys: string[]): string {
  let val: NestedValue = obj;
  for (const k of keys) {
    if (val && typeof val === "object") val = (val as Record<string, NestedValue>)[k];
    else return keys.join(".");
  }
  return typeof val === "string" ? val : keys.join(".");
}

const LanguageContext = createContext<{
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
}>({ lang: "hy", setLang: () => {}, t: (k) => k });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("hy");

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    // Migrate browsers that stored the old "am" code, otherwise returning
    // visitors silently fall back to the default.
    const normalised = stored === "am" ? "hy" : stored;
    if (normalised && LANGS.includes(normalised as Lang)) {
      setLangState(normalised as Lang);
      if (normalised !== stored) localStorage.setItem(STORAGE_KEY, normalised);
    }
  }, []);

  // Keep <html lang> in step with the active language: it drives screen-reader
  // pronunciation, hyphenation and hreflang. It was hardcoded "en" on a site
  // whose default language is Armenian.
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  function setLang(l: Lang) {
    setLangState(l);
    localStorage.setItem(STORAGE_KEY, l);
  }

  function t(key: string): string {
    return getNestedValue(TRANSLATIONS[lang] as unknown as Record<string, NestedValue>, key.split("."));
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() { return useContext(LanguageContext); }
export function useT() { return useContext(LanguageContext).t; }
