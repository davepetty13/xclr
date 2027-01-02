import type { Config } from "tailwindcss";

// Theme maps to the CSS custom-property tokens in app/globals.css.
// Never add raw hex here or in components (Spec §13).
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        card: "var(--card)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        faint: "var(--faint)",
        line: "var(--line)",
        hairline: "var(--hairline)",
        field: "var(--field)",
        segment: "var(--segment)",
        green: { DEFAULT: "var(--green)", soft: "var(--green-soft)" },
        ember: {
          DEFAULT: "var(--ember)",
          soft: "var(--ember-soft)",
          text: "var(--ember-text)",
        },
        amber: { DEFAULT: "var(--amber)", soft: "var(--amber-soft)", text: "var(--amber-text)" },
        violet: "var(--violet)",
        bmi: {
          under: "var(--bmi-under)",
          healthy: "var(--bmi-healthy)",
          over: "var(--bmi-over)",
          obese: "var(--bmi-obese)",
        },
        "control-border": "var(--control-border)",
        "switch-off": "var(--switch-off)",
        scrim: "var(--scrim)",
        "tour-dot": "var(--tour-dot)",
        // The camera is always dark, so these are the same in both looks.
        "mark-ember": "var(--mark-ember)",
        "mark-bg": "var(--mark-bg)",
        night: {
          DEFAULT: "var(--night)",
          text: "var(--night-text)",
          muted: "var(--night-muted)",
          soft: "var(--night-soft)",
        },
        track: "var(--track)",
        muscle: { today: "var(--muscle-today)", earlier: "var(--muscle-earlier)", none: "var(--muscle-none)" },
      },
      fontFamily: {
        // v3: Sora. `serif` kept as an alias so older classes still render Sora.
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        serif: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      // The one set of text sizes (v4.0). Nothing under 12px.
      fontSize: {
        "2xs": ["12px", "16px"],
        xs: ["13px", "18px"],
        sm: ["15px", "22px"],
        base: ["16px", "24px"],
        lg: ["19px", "26px"],
        xl: ["22px", "28px"],
        "2xl": ["26px", "32px"],
        "3xl": ["clamp(36px, 11.5vw, 48px)", "1.05"],
        hero: ["clamp(60px, 20.5vw, 88px)", "1"],
      },
      borderRadius: {
        card: "var(--radius-card)",
        tile: "var(--radius-tile)",
        chip: "var(--radius-chip)",
        control: "var(--radius-control)",
        mark: "var(--radius-mark)",
      },
      boxShadow: {
        pop: "var(--shadow-pop)",
      },
    },
  },
  plugins: [],
};
export default config;
