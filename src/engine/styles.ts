import type { Theme } from "./types";

/**
 * Stylesheet for rendered figures, generated from the theme. Scoped to
 * .dv-figure so it never touches the host page.
 */
export function figureCSS(theme: Theme): string {
  const c = theme.colors;
  return `
.dv-figure { margin: 0; padding: 0; font-family: ${theme.fonts.sans}; color: ${c.text}; background: ${c.surface}; }
.dv-figure * { box-sizing: border-box; }
.dv-header { margin: 0 0 14px; }
.dv-topline { margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: ${c.textMuted}; }
.dv-headline { margin: 0; font-family: ${theme.fonts.serif}; font-size: 24px; line-height: 1.2; font-weight: 700; }
.dv-description { margin: 6px 0 0; font-size: 16px; line-height: 1.4; }
.dv-chart-label { margin: 0 0 2px; font-size: 13px; font-weight: 600; color: ${c.textMuted}; }
.dv-chart { position: relative; }
.dv-svg { display: block; overflow: visible; }
.dv-bar { outline: none; cursor: default; }
.dv-bar:focus-visible .dv-hit { stroke: ${c.text}; stroke-width: 1.5; }
.dv-footer { margin-top: 12px; padding-top: 8px; border-top: 1px solid ${c.grid}; font-size: 12px; line-height: 1.45; color: ${c.textMuted}; }
.dv-footer p { margin: 0 0 4px; }
.dv-notes strong { color: ${c.text}; }
.dv-credits { display: flex; flex-wrap: wrap; gap: 4px 16px; }
.dv-data-link { color: ${c.text}; font-weight: 600; }
.dv-source-link { color: inherit; text-decoration: underline; text-decoration-color: ${c.axis}; text-underline-offset: 2px; }
.dv-source-link:hover { color: ${c.text}; }
.dv-tooltip { position: absolute; z-index: 2; pointer-events: none; padding: 6px 10px; border-radius: 6px; background: ${c.surface}; border: 1px solid ${c.grid}; box-shadow: 0 2px 8px rgba(0,0,0,0.12); font-size: 13px; line-height: 1.3; white-space: nowrap; }
.dv-tooltip-label { color: ${c.textMuted}; }
.dv-tooltip-value { font-weight: 700; font-size: 15px; }
.dv-tooltip-row { display: flex; align-items: center; gap: 6px; margin-top: 2px; }
.dv-tooltip-row strong { margin-left: auto; padding-left: 12px; }
.dv-tooltip-key { width: 10px; height: 10px; border-radius: 2px; flex: none; }
.dv-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0 0 10px; padding: 0; list-style: none; font-size: 13px; }
.dv-legend li { display: inline-flex; align-items: center; gap: 6px; }
.dv-legend-box { width: 12px; height: 12px; border-radius: 2px; }
.dv-legend-line { width: 16px; height: 3px; border-radius: 2px; }
.dv-overlay { outline: none; cursor: crosshair; }
.dv-area, .dv-dot { outline: none; }
.dv-dot:focus-visible { stroke: ${c.text}; stroke-width: 2; }
.dv-overlay:focus-visible { stroke: ${c.text}; stroke-width: 1; }
@media (max-width: 480px) { .dv-headline { font-size: 20px; } .dv-description { font-size: 15px; } }
`;
}
