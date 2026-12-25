/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        apple: {
          bg: "rgb(var(--apple-bg) / <alpha-value>)",
          surface: "rgb(var(--apple-surface) / <alpha-value>)",
          card: "rgb(var(--apple-card) / <alpha-value>)",
          cardHover: "rgb(var(--apple-card-hover) / <alpha-value>)",
          elevated: "rgb(var(--apple-elevated) / <alpha-value>)",
          border: "var(--apple-border)",
          borderSubtle: "var(--apple-border-subtle)",
          borderStrong: "var(--apple-border-strong)",
          blue: "rgb(var(--apple-blue) / <alpha-value>)",
          green: "rgb(var(--apple-green) / <alpha-value>)",
          amber: "rgb(var(--apple-amber) / <alpha-value>)",
          red: "rgb(var(--apple-red) / <alpha-value>)",
          purple: "rgb(var(--apple-purple) / <alpha-value>)",
          teal: "rgb(var(--apple-teal) / <alpha-value>)",
          muted: "rgb(var(--apple-muted) / <alpha-value>)",
          text: "rgb(var(--apple-text) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "\"SF Pro Display\"",
          "\"SF Pro Text\"",
          "\"Inter\"",
          "sans-serif",
        ],
        mono: [
          "\"SF Mono\"",
          "\"JetBrains Mono\"",
          "\"Fira Code\"",
          "monospace",
        ],
      },
      boxShadow: {
        apple: "var(--apple-shadow)",
        glow: "0 0 12px rgb(var(--apple-blue) / 0.35)",
        node: "var(--apple-node-shadow)",
      },
    },
  },
  plugins: [],
};
