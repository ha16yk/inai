"use client";
import { createContext, useContext, useState, useEffect } from "react";
import { en } from "./translations/en";
import { am } from "./translations/am";
import { ru } from "./translations/ru";

export type Lang = "am" | "en" | "ru";
const TRANSLATIONS = { am, en, ru };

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
}>({ lang: "am", setLang: () => {}, t: (k) => k });

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("am");

  useEffect(() => {
    const stored = localStorage.getItem("inai_lang") as Lang | null;
    if (stored && ["am", "en", "ru"].includes(stored)) setLangState(stored);
  }, []);

  function setLang(l: Lang) {
    setLangState(l);
    localStorage.setItem("inai_lang", l);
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
