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
        ink: "#24302c",
        moss: "#466653",
        leaf: "#6b946d",
        cream: "#f8f7f0",
        sand: "#ebe8d9",
        terracotta: "#b85c3d",
        honey: "#e2ad48",
      },
      boxShadow: {
        card: "0 8px 30px rgba(54, 66, 54, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
