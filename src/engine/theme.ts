import type { Theme } from "./types";

/**
 * The default theme. Everything site-specific lives here, so a fork can swap
 * fonts and colors without touching chart code.
 *
 * Each palette was checked with an OKLab color-vision-deficiency validator:
 * neighboring colors stay distinguishable for deuteranopia, protanopia and
 * tritanopia, and every color sits in a lightness band readable on white.
 */
export const defaultTheme: Theme = {
  name: "default",
  fonts: {
    sans: '"Source Sans 3", "Source Sans Pro", system-ui, -apple-system, "Segoe UI", sans-serif',
    serif: '"Source Serif 4", "Source Serif Pro", Georgia, "Times New Roman", serif',
  },
  fontStylesheet: "https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400;600;700&family=Source+Serif+4:opsz,wght@8..60,700&display=swap",
  colors: {
    text: "#1c1c1e",
    textMuted: "#5f6368",
    surface: "#ffffff",
    grid: "#e3e3e6",
    axis: "#8a8a90",
    muted: "#c4c6cc",
  },
  palettes: {
    harbor: {
      label: "Harbor",
      colors: ["#2a66b0", "#cf4a63", "#00949e", "#c08a16", "#7656a8", "#5b9140"],
    },
    ember: {
      label: "Ember",
      colors: ["#2f55a4", "#14907a", "#d8742c", "#b03f78", "#7d9a28", "#7a5cc2"],
    },
    confluence: {
      label: "Confluence",
      colors: ["#0092a8", "#e8663d", "#3b4cc0", "#c99700", "#b8417a", "#4f9a33"],
    },
  },
};

export function paletteColors(theme: Theme, name: string): string[] {
  return (theme.palettes[name] ?? Object.values(theme.palettes)[0]).colors;
}
