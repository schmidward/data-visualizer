import { max as d3max, min as d3min, scaleLinear, select } from "d3";
import { drawValueAxis } from "../components/axis";
import { textWidth, wrapLines } from "../components/measure";
import { createTooltip } from "../components/tooltip";
import { formatNumber } from "../format";
import { paletteColors } from "../theme";
import type { GraphicSpec, Row, Theme } from "../types";

/** Below this width, labels sit above their bars instead of beside them. */
export const STACKED_LABEL_BREAKPOINT = 480;

const BAR_HEIGHT = 22;
const BAR_GAP = 10;
const LABEL_SIZE = 14;
const LABEL_LINE = 17;
const VALUE_SIZE = 13;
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
  const stacked = width < STACKED_LABEL_BREAKPOINT;
  const rows = sortRows(spec.data, valueColumn, spec.bar.sort).filter((r) => typeof r[valueColumn] === "number");

  const values = rows.map((r) => r[valueColumn] as number);
  const fmt = (v: number) => formatNumber(v, spec.format);
  const valueWidth = spec.bar.showValues ? (d3max(values, (v) => textWidth(fmt(v), VALUE_SIZE, font, 600)) ?? 0) + VALUE_GAP : 0;
  const negWidth = spec.bar.showValues && values.some((v) => v < 0) ? valueWidth : 0;

  const labels = rows.map((r) => (r[labelColumn] === null ? "" : String(r[labelColumn])));
  const longest = d3max(labels, (l) => textWidth(l, LABEL_SIZE, font)) ?? 0;
  const labelWidth = stacked ? 0 : Math.min(longest, width * 0.36);

  const plotLeft = stacked ? negWidth : labelWidth + LABEL_GAP + negWidth;
  const plotWidth = Math.max(width - plotLeft - valueWidth - 4, 40);

  // Lay out each bar's band: wrapped label lines plus the bar itself.
  let cursor = 0;
  const bars: BarDatum[] = rows.map((row, i) => {
    const lines = wrapLines(labels[i], stacked ? width : labelWidth, LABEL_SIZE, font);
    const labelBlock = lines.length * LABEL_LINE;
    const bandHeight = stacked ? labelBlock + 4 + BAR_HEIGHT : Math.max(BAR_HEIGHT, labelBlock);
    const datum = { row, label: labels[i], value: values[i], lines, y: cursor, bandHeight };
    cursor += bandHeight + BAR_GAP;
    return datum;
  });
  const plotHeight = Math.max(cursor - BAR_GAP, 0);

  const lo = spec.bar.min ?? Math.min(0, d3min(values) ?? 0);
  const hi = spec.bar.max ?? Math.max(0, d3max(values) ?? 0);
  const x = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([0, plotWidth]).nice(stacked ? 4 : 6);

  // Bars grow from zero, or from the axis start when it is fixed above zero.
  const [d0, d1] = x.domain();
  const base = Math.min(Math.max(0, d0), d1);

  const colors = paletteColors(theme, spec.palette);
  const highlight = new Set(spec.bar.highlight);
  const fill = (d: BarDatum) => (highlight.size === 0 || highlight.has(d.label) ? colors[0] : theme.colors.muted);

  const svg = select(container)
    .append("svg")
    .attr("class", "dv-svg")
    .attr("width", width)
    .attr("height", plotHeight + AXIS_SPACE)
    .attr("viewBox", `0 0 ${width} ${plotHeight + AXIS_SPACE}`)
    .attr("aria-hidden", spec.text.altText ? "true" : null);

  const plot = svg.append("g").attr("transform", `translate(${plotLeft},${AXIS_SPACE})`);
  drawValueAxis(plot, x, { height: plotHeight, format: spec.format, theme, tickCount: stacked ? 4 : 6, fontFamily: font });

  const tooltip = createTooltip(container);
  const barTop = (d: BarDatum) => (stacked ? d.y + d.lines.length * LABEL_LINE + 4 : d.y + (d.bandHeight - BAR_HEIGHT) / 2);

  const group = plot
    .append("g")
    .attr("class", "dv-bars")
    .selectAll("g")
    .data(bars)
    .join("g")
    .attr("class", "dv-bar")
    .attr("tabindex", 0)
    .attr("aria-label", (d) => `${d.label}: ${fmt(d.value)}`)
    .on("pointerenter focus", function (_event, d) {
      tooltip.show(this as Element, { label: d.label, value: fmt(d.value) });
    })
    .on("pointerleave blur", () => tooltip.hide());

  // Generous invisible hit area covering the whole band.
  group
    .append("rect")
    .attr("class", "dv-hit")
    .attr("x", stacked ? 0 : -plotLeft)
    .attr("y", (d) => d.y - BAR_GAP / 2)
    .attr("width", width)
    .attr("height", (d) => d.bandHeight + BAR_GAP)
    .attr("fill", "transparent");

  group
    .append("path")
    .attr("d", (d) => barPath(x(Math.min(base, d.value)), x(Math.max(base, d.value)), barTop(d), BAR_HEIGHT, d.value >= base))
    .attr("fill", fill);

  // Labels: beside the bar (right-aligned) or above it on narrow screens.
  const label = group
    .append("text")
    .attr("font-family", font)
    .attr("font-size", LABEL_SIZE)
    .attr("fill", theme.colors.text)
    .attr("font-weight", (d) => (highlight.has(d.label) ? 600 : 400))
    .attr("text-anchor", stacked ? "start" : "end")
    // A halo in the surface color keeps labels readable where gridlines pass behind them.
    .attr("stroke", theme.colors.surface)
    .attr("stroke-width", stacked ? 4 : 0)
    .attr("stroke-linejoin", "round")
    .attr("paint-order", "stroke");
  label
    .selectAll("tspan")
    .data((d) => d.lines.map((line, i) => ({ line, i, d })))
    .join("tspan")
    .attr("x", stacked ? -negWidth : -(LABEL_GAP + negWidth))
    .attr("y", ({ i, d }) =>
      stacked
        ? d.y + (i + 1) * LABEL_LINE - 4
        : d.y + (d.bandHeight - d.lines.length * LABEL_LINE) / 2 + (i + 1) * LABEL_LINE - 4,
    )
    .text(({ line }) => line);

  if (spec.bar.showValues) {
    group
      .append("text")
      .attr("class", "dv-value")
      .attr("font-family", font)
      .attr("font-size", VALUE_SIZE)
      .attr("font-weight", 600)
      .attr("fill", theme.colors.text)
      .attr("stroke", theme.colors.surface)
      .attr("stroke-width", 4)
      .attr("stroke-linejoin", "round")
      .attr("paint-order", "stroke")
      .attr("text-anchor", (d) => (d.value < 0 ? "end" : "start"))
      .attr("x", (d) => (d.value < 0 ? x(d.value) - VALUE_GAP : x(d.value) + VALUE_GAP))
      .attr("y", (d) => barTop(d) + BAR_HEIGHT / 2 + VALUE_SIZE * 0.35)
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
