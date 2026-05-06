"use client";

import { useLanguage, type Lang } from "@/lib/i18n";
import { clsx } from "clsx";

const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "ru", label: "RU" },
  { code: "am", label: "ՀՅ" },
];

interface Props {
  className?: string;
}

export function LanguageSwitcher({ className }: Props) {
  const { lang, setLang } = useLanguage();

  return (
    <div className={clsx("flex items-center gap-1", className)}>
      {LANGS.map(({ code, label }, i) => (
        <span key={code} className="flex items-center gap-1">
          <button
            onClick={() => setLang(code)}
            className={clsx(
              "font-mono text-[10px] tracking-widest uppercase transition-colors duration-200",
              lang === code
                ? "text-cyan-primary"
                : "text-text-muted hover:text-text-secondary",
            )}
            aria-label={`Switch to ${code.toUpperCase()}`}
            aria-pressed={lang === code}
          >
            {label}
          </button>
          {i < LANGS.length - 1 && (
            <span className="font-mono text-[10px] text-text-muted/40">|</span>
          )}
        </span>
      ))}
    </div>
  );
}
