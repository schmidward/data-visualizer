import { max as d3max, min as d3min, scaleLinear, select } from "d3";
import { drawValueAxis } from "../components/axis";
import { buildLegend } from "../components/legend";
import { textWidth, wrapLines } from "../components/measure";
import { categoryOf, numberOf, seriesColors } from "../components/series";
import { createTooltip } from "../components/tooltip";
import { formatNumber } from "../format";
import { paletteColors } from "../theme";
import type { GraphicSpec, Row, Theme } from "../types";
import { barPath, stackRow, sortRows } from "./shared";

/** Below this width, type gets slightly smaller and labels may take a larger share of the width. */
export const NARROW_BREAKPOINT = 480;

const BAR_HEIGHT = 22;
const GROUPED_BAR_HEIGHT = 14;
const GROUPED_INNER_GAP = 2;
const BAR_GAP = 10;
const LABEL_GAP = 10;
const VALUE_GAP = 6;
const AXIS_SPACE = 24;

interface Band {
  row: Row;
  label: string;
  lines: string[];
  y: number;
  height: number;
  /** Top of the bar block inside the band. */
  barsTop: number;
}

/**
 * Horizontal bar chart. One value column draws simple bars (with optional
 * highlights); two or more draw grouped or stacked bars with a color key.
 * Labels always sit left of the axis and wrap when long.
 */
export function renderBar(container: HTMLElement, spec: GraphicSpec, width: number, theme: Theme): void {
  const { categoryColumn: catCol, valueColumns: series, bars: opts } = spec;
  const font = theme.fonts.sans;
  const narrow = width < NARROW_BREAKPOINT;
  const labelSize = narrow ? 13 : 14;
  const labelLine = narrow ? 15 : 17;
  const valueSize = narrow ? 12 : 13;
  const multi = series.length > 1;
  const stacked = multi && opts.mode === "stacked";
  const grouped = multi && !stacked;
  const fmt = (v: number) => formatNumber(v, spec.format);
  const keyed = seriesColors(spec, theme);

  const rows = sortRows(
    spec.data.filter((r) => series.some((c) => numberOf(r, c) !== null)),
    series,
    opts.sort,
    stacked,
  );
  if (multi) container.append(buildLegend(keyed));

  // Value-label space: widest printed value, on whichever sides values can fall.
  const hidden = new Set(opts.hideValues);
  const printed: number[] = [];
  if (opts.showValues) {
    for (const r of rows) {
      if (hidden.has(categoryOf(r, catCol))) continue;
      if (stacked) printed.push(stackRow(r, series).total);
      else for (const c of series) printed.push(numberOf(r, c) ?? 0);
    }
  }
  const valueWidth = printed.length ? (d3max(printed, (v) => textWidth(fmt(v), valueSize, font, 600)) ?? 0) + VALUE_GAP : 0;
  const negWidth = printed.some((v) => v < 0) ? valueWidth : 0;

  const labels = rows.map((r) => categoryOf(r, catCol));
  const longest = d3max(labels, (l) => textWidth(l, labelSize, font)) ?? 0;
  const labelWidth = Math.min(longest, width * (narrow ? 0.4 : 0.36));
  const plotLeft = labelWidth + LABEL_GAP + negWidth;
  const plotWidth = Math.max(width - plotLeft - valueWidth - 4, 40);

  const blockHeight = grouped ? series.length * GROUPED_BAR_HEIGHT + (series.length - 1) * GROUPED_INNER_GAP : BAR_HEIGHT;
  let cursor = 0;
  const bands: Band[] = rows.map((row, i) => {
    const lines = wrapLines(labels[i], labelWidth, labelSize, font);
    const height = Math.max(blockHeight, lines.length * labelLine);
    const band = { row, label: labels[i], lines, y: cursor, height, barsTop: cursor + (height - blockHeight) / 2 };
    cursor += height + BAR_GAP;
    return band;
  });
  const plotHeight = Math.max(cursor - BAR_GAP, 0);

  // Domain: stacked bars extend to the sum of positives and of negatives.
  const extents = rows.flatMap((r) => {
    if (stacked) {
      const s = stackRow(r, series);
      return [s.negative, s.positive];
    }
    return series.map((c) => numberOf(r, c) ?? 0);
  });
  const lo = opts.min ?? Math.min(0, d3min(extents) ?? 0);
  const hi = opts.max ?? Math.max(0, d3max(extents) ?? 0);
  const x = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([0, plotWidth]).nice(narrow ? 4 : 6);
  const [d0, d1] = x.domain();
  const base = Math.min(Math.max(0, d0), d1);

  const colors = paletteColors(theme, spec.palette);
  const highlight = new Map(opts.highlight.map((h) => [h.label, h.color]));
  const singleFill = (label: string) => {
    if (highlight.size === 0) return colors[0];
    const slot = highlight.get(label);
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
  const describe = (b: Band) =>
    multi
      ? `${b.label}: ${series.map((c) => `${c} ${fmt(numberOf(b.row, c) ?? 0)}`).join(", ")}`
      : `${b.label}: ${fmt(numberOf(b.row, series[0]) ?? 0)}`;

  const group = plot
    .append("g")
    .attr("class", "dv-bars")
    .selectAll("g")
    .data(bands)
    .join("g")
    .attr("class", "dv-bar")
    .attr("aria-label", describe);

  group
    .append("rect")
    .attr("class", "dv-hit")
    .attr("x", -plotLeft)
    .attr("y", (b) => b.y - BAR_GAP / 2)
    .attr("width", width)
    .attr("height", (b) => b.height + BAR_GAP)
    .attr("fill", "transparent");

  // Marks
  group.each(function (b) {
    const g = select(this);
    if (stacked) {
      const segments = stackRow(b.row, series).segments;
      for (const seg of segments) {
        const color = keyed[seg.index].color;
        g.append("rect")
          .attr("class", "dv-mark")
          .attr("x", x(Math.min(seg.start, seg.end)))
          .attr("y", b.barsTop)
          .attr("width", Math.max(Math.abs(x(seg.end) - x(seg.start)), 0))
          .attr("height", BAR_HEIGHT)
          .attr("fill", color)
          .attr("stroke", theme.colors.surface)
          .attr("stroke-width", 1);
      }
    } else {
      series.forEach((c, i) => {
        const v = numberOf(b.row, c);
        if (v === null) return;
        const top = grouped ? b.barsTop + i * (GROUPED_BAR_HEIGHT + GROUPED_INNER_GAP) : b.barsTop;
        const h = grouped ? GROUPED_BAR_HEIGHT : BAR_HEIGHT;
        g.append("path")
          .attr("class", "dv-mark")
          .attr("d", barPath(x(Math.min(base, v)), x(Math.max(base, v)), top, h, v >= base))
          .attr("fill", multi ? keyed[i].color : singleFill(b.label));
      });
    }
  });

  // Labels, right-aligned left of the axis and centered on their band.
  const label = group
    .append("text")
    .attr("font-family", font)
    .attr("font-size", labelSize)
    .attr("fill", theme.colors.text)
    .attr("font-weight", (b) => (!multi && highlight.has(b.label) ? 600 : 400))
    .attr("text-anchor", "end");
  label
    .selectAll("tspan")
    .data((b) => b.lines.map((line, i) => ({ line, i, b })))
    .join("tspan")
    .attr("x", -(LABEL_GAP + negWidth))
    .attr("y", ({ i, b }) => b.y + (b.height - b.lines.length * labelLine) / 2 + (i + 1) * labelLine - (labelLine - labelSize * 0.7) / 2)
    .text(({ line }) => line);

  // Values at bar ends (the total for stacked bars).
  if (opts.showValues) {
    const valueText = (g: ReturnType<typeof group.filter>, v: number, y: number) =>
      g
        .append("text")
        .attr("class", "dv-value")
        .attr("font-family", font)
        .attr("font-size", valueSize)
        .attr("font-weight", 600)
        .attr("fill", theme.colors.text)
        .attr("text-anchor", v < base ? "end" : "start")
        .attr("x", v < base ? x(v) - VALUE_GAP : x(v) + VALUE_GAP)
        .attr("y", y + valueSize * 0.35)
        .text(fmt(v));
    group
      .filter((b) => !hidden.has(b.label))
      .each(function (b) {
        const g = select(this) as unknown as ReturnType<typeof group.filter>;
        if (stacked) {
          const { total, positive, negative } = stackRow(b.row, series);
          valueText(g, total, b.barsTop + BAR_HEIGHT / 2).attr("x", total < 0 ? x(negative) - VALUE_GAP : x(positive) + VALUE_GAP);
          return;
        }
        series.forEach((c, i) => {
          const v = numberOf(b.row, c);
          if (v === null) return;
          const h = grouped ? GROUPED_BAR_HEIGHT : BAR_HEIGHT;
          const top = grouped ? b.barsTop + i * (GROUPED_BAR_HEIGHT + GROUPED_INNER_GAP) : b.barsTop;
          valueText(g, v, top + h / 2).attr("font-size", grouped ? Math.min(valueSize, 12) : valueSize);
        });
      });
  }

  if (tooltip) {
    group
      .attr("tabindex", 0)
      .on("pointerenter focus", function (_event, b) {
        const node = this as SVGGElement;
        const values = node.querySelectorAll(".dv-value");
        const marks = node.querySelectorAll(".dv-mark");
        const anchor = values[values.length - 1] ?? marks[marks.length - 1] ?? node;
        const rows = multi
          ? keyed.map((k) => ({ name: k.name, color: k.color, value: fmt(numberOf(b.row, k.name) ?? 0) }))
          : [{ value: fmt(numberOf(b.row, series[0]) ?? 0) }];
        if (stacked) rows.push({ name: "Total", color: "", value: fmt(stackRow(b.row, series).total) });
        tooltip.show(anchor, b.label, rows);
      })
      .on("pointerleave blur", () => tooltip.hide());
  }
}

export { barPath, sortRows };
