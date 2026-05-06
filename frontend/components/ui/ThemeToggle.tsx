"use client";

import { useTheme } from "@/components/providers/ThemeProvider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      onClick={toggle}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`flex items-center justify-center w-8 h-8 rounded-sm border transition-colors duration-150 border-bg-border hover:border-cyan-primary/40 text-text-muted hover:text-cyan-primary ${className}`}
    >
      {isDark ? (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="7" cy="7" r="3" />
          <line x1="7" y1="1" x2="7" y2="2.5" strokeLinecap="round" />
          <line x1="7" y1="11.5" x2="7" y2="13" strokeLinecap="round" />
          <line x1="1" y1="7" x2="2.5" y2="7" strokeLinecap="round" />
          <line x1="11.5" y1="7" x2="13" y2="7" strokeLinecap="round" />
          <line x1="2.93" y1="2.93" x2="3.99" y2="3.99" strokeLinecap="round" />
          <line x1="10.01" y1="10.01" x2="11.07" y2="11.07" strokeLinecap="round" />
          <line x1="11.07" y1="2.93" x2="10.01" y2="3.99" strokeLinecap="round" />
          <line x1="3.99" y1="10.01" x2="2.93" y2="11.07" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M11.5 8.5A5 5 0 1 1 5.5 2.5a3.5 3.5 0 0 0 6 6z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}
