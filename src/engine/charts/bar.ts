import { max as d3max, min as d3min, scaleLinear, select } from "d3";
import { drawValueAxis } from "../components/axis";
import { textWidth, wrapLines } from "../components/measure";
import { createTooltip } from "../components/tooltip";
import { formatNumber } from "../format";
import { paletteColors } from "../theme";
import type { GraphicSpec, Row, Theme } from "../types";

/** Below this width, type gets slightly smaller and labels may take a larger share of the width. */
export const NARROW_BREAKPOINT = 480;

const BAR_HEIGHT = 22;
const BAR_GAP = 10;
const LABEL_SIZE = 14;
const LABEL_SIZE_NARROW = 13;
const LABEL_LINE = 17;
const LABEL_LINE_NARROW = 15;
const VALUE_SIZE = 13;
const VALUE_SIZE_NARROW = 12;
const AXIS_SPACE = 24;
const LABEL_GAP = 10;
const VALUE_GAP = 6;
const CORNER = 4;

interface BarDatum {
  row: Row;
  label: string;
  value: number;
  lines: string[];
  y: number;
  bandHeight: number;
}

export function sortRows(rows: Row[], valueColumn: string, sort: GraphicSpec["bar"]["sort"]): Row[] {
  const num = (r: Row) => (typeof r[valueColumn] === "number" ? (r[valueColumn] as number) : -Infinity);
  if (sort === "descending") return [...rows].sort((a, b) => num(b) - num(a));
  if (sort === "ascending") return [...rows].sort((a, b) => num(a) - num(b));
  return rows;
}

/**
 * Horizontal bar chart. Bars grow from zero (or from a negative minimum),
 * values sit at the bar ends, and highlighted bars stand out in the palette's
 * first color while the rest go muted.
 */
export function renderBar(container: HTMLElement, spec: GraphicSpec, width: number, theme: Theme): void {
  const { labelColumn, valueColumn } = spec.bar;
  const font = theme.fonts.sans;
  const narrow = width < NARROW_BREAKPOINT;
  const labelSize = narrow ? LABEL_SIZE_NARROW : LABEL_SIZE;
  const labelLine = narrow ? LABEL_LINE_NARROW : LABEL_LINE;
  const valueSize = narrow ? VALUE_SIZE_NARROW : VALUE_SIZE;
  const rows = sortRows(spec.data, valueColumn, spec.bar.sort).filter((r) => typeof r[valueColumn] === "number");

  const values = rows.map((r) => r[valueColumn] as number);
  const fmt = (v: number) => formatNumber(v, spec.format);
  const hidden = new Set(spec.bar.hideValues ?? []);
  const labelOf = (r: Row) => (r[labelColumn] === null ? "" : String(r[labelColumn]));
  const shownValues = spec.bar.showValues ? rows.filter((r) => !hidden.has(labelOf(r))).map((r) => r[valueColumn] as number) : [];
  const valueWidth = shownValues.length ? (d3max(shownValues, (v) => textWidth(fmt(v), valueSize, font, 600)) ?? 0) + VALUE_GAP : 0;
  const negWidth = shownValues.some((v) => v < 0) ? valueWidth : 0;

  const labels = rows.map(labelOf);
  const longest = d3max(labels, (l) => textWidth(l, labelSize, font)) ?? 0;
  // Labels always sit left of the bars. Long ones wrap onto extra lines.
  const labelWidth = Math.min(longest, width * (narrow ? 0.4 : 0.36));

  const plotLeft = labelWidth + LABEL_GAP + negWidth;
  const plotWidth = Math.max(width - plotLeft - valueWidth - 4, 40);

  // Lay out each bar's band: wrapped label lines plus the bar itself.
  let cursor = 0;
  const bars: BarDatum[] = rows.map((row, i) => {
    const lines = wrapLines(labels[i], labelWidth, labelSize, font);
    const bandHeight = Math.max(BAR_HEIGHT, lines.length * labelLine);
    const datum = { row, label: labels[i], value: values[i], lines, y: cursor, bandHeight };
    cursor += bandHeight + BAR_GAP;
    return datum;
  });
  const plotHeight = Math.max(cursor - BAR_GAP, 0);

  const lo = spec.bar.min ?? Math.min(0, d3min(values) ?? 0);
  const hi = spec.bar.max ?? Math.max(0, d3max(values) ?? 0);
  const x = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([0, plotWidth]).nice(narrow ? 4 : 6);

  // Bars grow from zero, or from the axis start when it is fixed above zero.
  const [d0, d1] = x.domain();
  const base = Math.min(Math.max(0, d0), d1);

  const colors = paletteColors(theme, spec.palette);
  const highlight = new Map(spec.bar.highlight.map((h) => [h.label, h.color]));
  const fill = (d: BarDatum) => {
    if (highlight.size === 0) return colors[0];
    const slot = highlight.get(d.label);
    return slot === undefined ? theme.colors.muted : colors[slot % colors.length];
  };

  const svg = select(container)
    .append("svg")
    .attr("class", "dv-svg")
    .attr("width", width)
    .attr("height", plotHeight + AXIS_SPACE)
    .attr("viewBox", `0 0 ${width} ${plotHeight + AXIS_SPACE}`)
    .attr("aria-hidden", spec.text.altText ? "true" : null);

  const plot = svg.append("g").attr("transform", `translate(${plotLeft},${AXIS_SPACE})`);
  drawValueAxis(plot, x, { height: plotHeight, format: spec.format, theme, tickCount: narrow ? 4 : 6, fontFamily: font });

  const tooltip = spec.tooltips === false ? null : createTooltip(container);
  const barTop = (d: BarDatum) => d.y + (d.bandHeight - BAR_HEIGHT) / 2;

  const group = plot
    .append("g")
    .attr("class", "dv-bars")
    .selectAll("g")
    .data(bars)
    .join("g")
    .attr("class", "dv-bar")
    .attr("aria-label", (d) => `${d.label}: ${fmt(d.value)}`);

  if (tooltip) {
    group
      .attr("tabindex", 0)
      .on("pointerenter focus", function (_event, d) {
        // Anchor beside the value label when it's shown, otherwise beside the bar end.
        const node = this as SVGGElement;
        const anchor = node.querySelector(".dv-value") ?? node.querySelector("path") ?? node;
        tooltip.show(anchor, { label: d.label, value: fmt(d.value) });
      })
      .on("pointerleave blur", () => tooltip.hide());
  }

  // Generous invisible hit area covering the whole band.
  group
    .append("rect")
    .attr("class", "dv-hit")
    .attr("x", -plotLeft)
    .attr("y", (d) => d.y - BAR_GAP / 2)
    .attr("width", width)
    .attr("height", (d) => d.bandHeight + BAR_GAP)
    .attr("fill", "transparent");

  group
    .append("path")
    .attr("d", (d) => barPath(x(Math.min(base, d.value)), x(Math.max(base, d.value)), barTop(d), BAR_HEIGHT, d.value >= base))
    .attr("fill", fill);

  // Labels sit left of the axis, right-aligned and vertically centered on their bar.
  const label = group
    .append("text")
    .attr("font-family", font)
    .attr("font-size", labelSize)
    .attr("fill", theme.colors.text)
    .attr("font-weight", (d) => (highlight.has(d.label) ? 600 : 400))
    .attr("text-anchor", "end");
  label
    .selectAll("tspan")
    .data((d) => d.lines.map((line, i) => ({ line, i, d })))
    .join("tspan")
    .attr("x", -(LABEL_GAP + negWidth))
    .attr("y", ({ i, d }) => d.y + (d.bandHeight - d.lines.length * labelLine) / 2 + (i + 1) * labelLine - (labelLine - labelSize * 0.7) / 2)
    .text(({ line }) => line);

  if (spec.bar.showValues) {
    group
      .filter((d) => !hidden.has(d.label))
      .append("text")
      .attr("class", "dv-value")
      .attr("font-family", font)
      .attr("font-size", valueSize)
      .attr("font-weight", 600)
      .attr("fill", theme.colors.text)
      .attr("stroke", theme.colors.surface)
      .attr("stroke-width", 4)
      .attr("stroke-linejoin", "round")
      .attr("paint-order", "stroke")
      .attr("text-anchor", (d) => (d.value < 0 ? "end" : "start"))
      .attr("x", (d) => (d.value < 0 ? x(d.value) - VALUE_GAP : x(d.value) + VALUE_GAP))
      .attr("y", (d) => barTop(d) + BAR_HEIGHT / 2 + valueSize * 0.35)
      .text((d) => fmt(d.value));
  }
}

/** A bar with rounded corners only on its data end, square at the baseline. */
export function barPath(x0: number, x1: number, y: number, h: number, positive: boolean): string {
  const w = Math.max(x1 - x0, 0);
  const r = Math.min(CORNER, w, h / 2);
  if (w === 0) return "";
  if (positive) {
    return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
  }
  return `M${x1},${y}H${x0 + r}Q${x0},${y} ${x0},${y + r}V${y + h - r}Q${x0},${y + h} ${x0 + r},${y + h}H${x1}Z`;
}
