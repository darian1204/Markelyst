import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "rgb(var(--color-text) / <alpha-value>)",
        moss: "rgb(var(--color-primary) / <alpha-value>)",
        leaf: "rgb(var(--color-success) / <alpha-value>)",
        cream: "rgb(var(--color-background) / <alpha-value>)",
        sand: "rgb(var(--color-border) / <alpha-value>)",
        terracotta: "rgb(var(--color-accent) / <alpha-value>)",
        honey: "rgb(var(--color-highlight) / <alpha-value>)",
        "app-bg": "rgb(var(--color-background) / <alpha-value>)",
        "app-surface": "rgb(var(--color-surface) / <alpha-value>)",
        "app-surface-muted": "rgb(var(--color-surface-muted) / <alpha-value>)",
        "app-surface-strong": "rgb(var(--color-surface-strong) / <alpha-value>)",
        "app-text": "rgb(var(--color-text) / <alpha-value>)",
        "app-text-muted": "rgb(var(--color-text-muted) / <alpha-value>)",
        "app-border": "rgb(var(--color-border) / <alpha-value>)",
        "app-primary": "rgb(var(--color-primary) / <alpha-value>)",
        "app-primary-strong": "rgb(var(--color-primary-strong) / <alpha-value>)",
        "app-success": "rgb(var(--color-success) / <alpha-value>)",
        "app-accent": "rgb(var(--color-accent) / <alpha-value>)",
        "app-highlight": "rgb(var(--color-highlight) / <alpha-value>)",
        "app-on-strong": "rgb(var(--color-on-strong) / <alpha-value>)",
      },
      boxShadow: {
        card: "0 8px 30px rgba(54, 66, 54, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
