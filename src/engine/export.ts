import { wrapLines, textWidth } from "./components/measure";
import { smartQuotes } from "./format";
import { render } from "./render";
import { defaultTheme } from "./theme";
import type { GraphicSpec, Theme } from "./types";
import { NARROW_BREAKPOINT } from "./charts/bar";

export interface SVGExport {
  svg: string;
  width: number;
  height: number;
}

const escapeXML = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The whole graphic (topline, headline, description, chart, notes, source and
 * credit) as one standalone SVG, for print, PNG export and social images.
 * Interactive parts (tooltips, the data link) are left out.
 *
 * `fontCSS` is placed in the SVG's stylesheet, e.g. @font-face rules with
 * embedded fonts so the text renders correctly when drawn to a canvas.
 */
export function graphicSVG(spec: GraphicSpec, width: number, opts: { theme?: Theme; padding?: number; fontCSS?: string } = {}): SVGExport {
  const theme = opts.theme ?? defaultTheme;
  const pad = opts.padding ?? 0;
  const inner = Math.max(Math.floor(width - pad * 2), 200);
  const narrow = inner < NARROW_BREAKPOINT;
  const c = theme.colors;
  const sans = theme.fonts.sans;
  const serif = theme.fonts.serif;

  // Draw the chart offscreen at the same width so layout matches the live graphic.
  const host = document.createElement("div");
  host.style.cssText = `position:absolute;left:-100000px;top:0;width:${inner}px;`;
  document.body.append(host);
  render(host, { ...spec, tooltips: false, dataDownload: false }, { width: inner, theme });

  const parts: string[] = [];
  let y = pad;
  const text = (lines: string[], o: { size: number; lineHeight: number; family: "sans" | "serif"; weight?: number; fill?: string; spacing?: number }) => {
    const tspans = lines
      .map((line, i) => `<tspan x="${pad}" y="${(y + o.size * 0.95 + i * o.size * o.lineHeight).toFixed(1)}">${escapeXML(line)}</tspan>`)
      .join("");
    parts.push(
      `<text class="dv-${o.family}" font-size="${o.size}" font-weight="${o.weight ?? 400}" fill="${o.fill ?? c.text}"${o.spacing ? ` letter-spacing="${o.spacing}"` : ""}>${tspans}</text>`,
    );
    y += lines.length * o.size * o.lineHeight;
  };
  const t = spec.text;

  // Header.
  if (t.topline) {
    text([smartQuotes(t.topline).toUpperCase()], { size: 12, lineHeight: 1.2, family: "sans", weight: 700, fill: c.textMuted, spacing: 0.96 });
    y += 6;
  }
  if (t.headline) {
    const size = narrow ? 20 : 24;
    text(wrapLines(smartQuotes(t.headline), inner, size, serif, 700), { size, lineHeight: 1.2, family: "serif", weight: 700 });
  }
  if (t.description) {
    const size = narrow ? 15 : 16;
    y += t.headline ? 6 : 0;
    text(wrapLines(smartQuotes(t.description), inner, size, sans), { size, lineHeight: 1.4, family: "sans" });
  }
  if (t.topline || t.headline || t.description) y += 14;
  if (t.chartLabel) {
    text([smartQuotes(t.chartLabel)], { size: 13, lineHeight: 1.3, family: "sans", weight: 600, fill: c.textMuted });
    y += 2;
  }

  // Chart: color keys and SVG layers, in page order.
  const chart = host.querySelector(".dv-chart");
  for (const child of Array.from(chart?.children ?? [])) {
    if (child.classList.contains("dv-legend")) {
      let x = pad;
      const rowHeight = 18;
      for (const item of Array.from(child.querySelectorAll("li"))) {
        const swatch = item.querySelector("span") as HTMLElement | null;
        const label = item.textContent ?? "";
        const isLine = swatch?.classList.contains("dv-legend-line");
        const w = (isLine ? 16 : 12) + 6 + textWidth(label, 13, sans);
        if (x > pad && x + w > pad + inner) {
          x = pad;
          y += rowHeight;
        }
        const color = swatch?.style.background ?? c.text;
        parts.push(
          isLine
            ? `<rect x="${x}" y="${y + 7.5}" width="16" height="3" rx="1.5" fill="${escapeXML(color)}"/>`
            : `<rect x="${x}" y="${y + 3}" width="12" height="12" rx="2" fill="${escapeXML(color)}"/>`,
        );
        parts.push(`<text class="dv-sans" font-size="13" x="${x + (isLine ? 22 : 18)}" y="${y + 13.5}" fill="${c.text}">${escapeXML(label)}</text>`);
        x += w + 16;
      }
      y += rowHeight + 10;
    } else if (child.tagName.toLowerCase() === "svg") {
      const clone = child.cloneNode(true) as SVGSVGElement;
      const h = Number(clone.getAttribute("height")) || 0;
      clone.setAttribute("x", String(pad));
      clone.setAttribute("y", String(y));
      clone.removeAttribute("class");
      clone.removeAttribute("aria-hidden");
      clone.style.overflow = "visible";
      clone.querySelectorAll("[tabindex]").forEach((n) => n.removeAttribute("tabindex"));
      parts.push(new XMLSerializer().serializeToString(clone));
      y += h;
    }
  }
  host.remove();

  // Footer.
  const footer: string[][] = [];
  if (t.notes) footer.push(wrapLines(`Note: ${smartQuotes(t.notes)}`, inner, 12, sans));
  const credits = [t.source ? `Source: ${smartQuotes(t.source)}` : "", t.credit ? `Credit: ${smartQuotes(t.credit)}` : ""].filter(Boolean);
  if (footer.length || credits.length) {
    y += 12;
    parts.push(`<line x1="${pad}" x2="${pad + inner}" y1="${y + 0.5}" y2="${y + 0.5}" stroke="${c.grid}"/>`);
    y += 8;
    for (const lines of footer) {
      text(lines, { size: 12, lineHeight: 1.45, family: "sans", fill: c.textMuted });
      y += 4;
    }
    // Source and credit side by side with a 16px gap, like the live graphic; each wraps on its own if needed.
    let x = pad;
    let rowLines = 1;
    for (const item of credits) {
      const w = textWidth(item, 12, sans);
      if (x > pad && x + w > pad + inner) {
        x = pad;
        y += rowLines * 12 * 1.45;
        rowLines = 1;
      }
      const lines = x === pad && w > inner ? wrapLines(item, inner, 12, sans) : [item];
      const tspans = lines.map((line, i) => `<tspan x="${x}" y="${(y + 12 * 0.95 + i * 12 * 1.45).toFixed(1)}">${escapeXML(line)}</tspan>`).join("");
      parts.push(`<text class="dv-sans" font-size="12" fill="${c.textMuted}">${tspans}</text>`);
      rowLines = Math.max(rowLines, lines.length);
      x += w + 16;
    }
    if (credits.length) y += rowLines * 12 * 1.45;
  }

  const height = Math.ceil(y + pad);
  const style = `${opts.fontCSS ?? ""}.dv-sans{font-family:${sans}}.dv-serif{font-family:${serif}}`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<style><![CDATA[${style.replace(/]]>/g, "")}]]></style>` +
    `<rect width="${width}" height="${height}" fill="${c.surface}"/>` +
    parts.join("") +
    `</svg>`;
  return { svg, width, height };
}
