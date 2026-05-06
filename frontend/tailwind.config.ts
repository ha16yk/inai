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
        // Backgrounds — CSS-variable driven (supports dark/light theme toggle)
        "bg-base":    "var(--bg-base)",
        "bg-surface": "var(--bg-surface)",
        "bg-card":    "var(--bg-card)",
        "bg-hover":   "var(--bg-hover)",
        "bg-border":  "var(--bg-border)",
        // Primary accent — Electric Cyan
        "cyan-glow":    "var(--cyan-glow)",
        "cyan-primary": "var(--cyan-primary)",
        "cyan-dark":    "var(--cyan-dark)",
        // Secondary accent — Electric Violet
        "violet-deep":  "#7c3aed",
        "violet-mid":   "#a855f7",
        "violet-light": "#d8b4fe",
        // Text
        "text-primary":   "var(--text-primary)",
        "text-secondary": "var(--text-secondary)",
        "text-muted":     "var(--text-muted)",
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
