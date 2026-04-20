import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Backgrounds
        "bg-base": "#080808",
        "bg-surface": "#0f0f0f",
        "bg-card": "#1a1a1a",
        "bg-hover": "#252525",
        "bg-border": "#333333",
        // Primary accent — Electric Cyan
        "cyan-glow": "#00fff0",
        "cyan-primary": "#00d4d0",
        "cyan-dark": "#00a8a4",
        // Secondary accent — Electric Violet
        "violet-deep": "#7c3aed",
        "violet-mid": "#a855f7",
        "violet-light": "#d8b4fe",
        // Text
        "text-primary": "#ffffff",
        "text-secondary": "#a0a0a0",
        "text-muted": "#555555",
      },
      fontFamily: {
        // display: loaded via @font-face or CDN in globals.css
        display: ["var(--font-display,_'PP_Neue_Montreal')", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "DM Sans", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "monospace"],
      },
      boxShadow: {
        "glow-cyan": "0 0 20px rgba(0, 212, 208, 0.3)",
        "glow-cyan-strong": "0 0 40px rgba(0, 212, 208, 0.5)",
        "glow-violet": "0 0 20px rgba(168, 85, 247, 0.3)",
      },
      animation: {
        "float": "float 6s ease-in-out infinite",
        "pulse-glow": "pulseGlow 2s ease-in-out infinite",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-20px)" },
        },
        pulseGlow: {
          "0%, 100%": { boxShadow: "0 0 20px rgba(0, 212, 208, 0.3)" },
          "50%": { boxShadow: "0 0 40px rgba(0, 212, 208, 0.6)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
