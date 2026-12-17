import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"]
      },
      colors: {
        ink: "#080a10",
        panel: "#10131c",
        line: "#263044",
        violet: "#8b5cf6",
        amber: "#f59e0b",
        coral: "#fb7185",
        mint: "#34d399"
      }
    }
  },
  plugins: []
} satisfies Config;
