import { max as d3max, min as d3min, scaleBand, scaleLinear, select } from "d3";
import { drawYAxis, yAxisLabelWidth } from "../components/axis";
import { buildLegend } from "../components/legend";
import { textWidth, wrapLines } from "../components/measure";
import { categoryOf, numberOf, seriesColors } from "../components/series";
import { createTooltip } from "../components/tooltip";
import { formatNumber } from "../format";
import { paletteColors } from "../theme";
import type { GraphicSpec, Theme } from "../types";
import { NARROW_BREAKPOINT } from "./bar";
import { columnPath, sortRows, stackRow } from "./shared";

const LABEL_LINE = 15;
const MAX_LABEL_LINES = 3;
/** Degrees that crowded column labels tilt. */
const ANGLE = 40;
const MAX_ANGLED_WIDTH = 150;

/** Shorten text with an ellipsis so it fits in a width. */
function truncate(label: string, room: number, size: number, font: string): string {
  if (textWidth(label, size, font) <= room) return label;
  let cut = label;
  while (cut.length > 1 && textWidth(`${cut}…`, size, font) > room) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}
const TOP_SPACE = 20;
const AXIS_GAP = 8;

/**
 * Vertical column chart. One value column draws simple columns with optional
 * highlights; two or more draw grouped or stacked columns with a color key.
 * Category labels wrap under each column; when columns are too thin for their
 * labels, labels tilt 40 degrees instead.
 */
export function renderColumn(container: HTMLElement, spec: GraphicSpec, width: number, theme: Theme): void {
  const { categoryColumn: catCol, valueColumns: series, bars: opts } = spec;
  const font = theme.fonts.sans;
  const narrow = width < NARROW_BREAKPOINT;
  const labelSize = narrow ? 12 : 13;
  const valueSize = narrow ? 11 : 12;
  const multi = series.length > 1;
  const stacked = multi && opts.mode === "stacked";
  const grouped = multi && !stacked;
  const fmt = (v: number) => formatNumber(v, spec.format);
  const keyed = seriesColors(spec, theme);
  const tickCount = narrow ? 4 : 5;

  const rows = sortRows(
    spec.data.filter((r) => series.some((c) => numberOf(r, c) !== null)),
    series,
    opts.sort,
    stacked,
  );
  if (multi) container.append(buildLegend(keyed));
  const labels = rows.map((r) => categoryOf(r, catCol));

  const extents = rows.flatMap((r) => {
    if (stacked) {
      const s = stackRow(r, series);
      return [s.negative, s.positive];
    }
    return series.map((c) => numberOf(r, c) ?? 0);
  });
  const lo = opts.min ?? Math.min(0, d3min(extents) ?? 0);
  const hi = opts.max ?? Math.max(0, d3max(extents) ?? 0);
  const plotHeight = narrow ? 240 : Math.round(Math.min(Math.max(width * 0.42, 260), 400));
  const y = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([plotHeight, 0]).nice(tickCount);
  const [d0, d1] = y.domain();
  const base = Math.min(Math.max(0, d0), d1);

  const axisWidth = yAxisLabelWidth(y, spec.format, tickCount, (s) => textWidth(s, 12, font));
  const plotLeft = Math.ceil(axisWidth) + AXIS_GAP;
  const plotWidth = Math.max(width - plotLeft - 2, 40);

  const x = scaleBand<string>()
    .domain(rows.map((_, i) => String(i)))
    .range([0, plotWidth])
    .paddingInner(multi ? 0.25 : 0.2)
    .paddingOuter(0.1);
  const band = x.bandwidth();
  const inner = grouped ? scaleBand<string>().domain(series).range([0, band]).paddingInner(0.08) : null;

  // Category labels: wrap under each column when every word fits; otherwise
  // angle every label up from the bottom of its column so none are dropped.
  const labelRoom = x.step() - 4;
  const widestWord = d3max(labels.flatMap((l) => l.split(/\s+/)), (w) => textWidth(w, labelSize, font)) ?? 0;
  const angled = widestWord > labelRoom;
  const cos = Math.cos((ANGLE * Math.PI) / 180);
  const sin = Math.sin((ANGLE * Math.PI) / 180);
  const labelLines = labels.map((l, i) => {
    if (!angled) return wrapLines(l, labelRoom, labelSize, font).slice(0, MAX_LABEL_LINES);
    // Keep the label inside the graphic on the left.
    const center = plotLeft + (x(String(i)) ?? 0) + band / 2;
    return [truncate(l, Math.min(MAX_ANGLED_WIDTH, (center + 14) / cos), labelSize, font)];
  });
  const labelBlock = angled
    ? Math.ceil((d3max(labelLines, (l) => textWidth(l[0], labelSize, font)) ?? 0) * sin + labelSize * cos) + 14
    : (d3max(labelLines, (l) => l.length) ?? 1) * LABEL_LINE + 8;

  const colors = paletteColors(theme, spec.palette);
  const highlight = new Map(opts.highlight.map((h) => [h.label, h.color]));
  const singleFill = (label: string) => {
    if (highlight.size === 0) return colors[0];
    const slot = highlight.get(label);
    return slot === undefined ? theme.colors.muted : colors[slot % colors.length];
  };

  const totalHeight = TOP_SPACE + plotHeight + labelBlock;
  const svg = select(container)
    .append("svg")
    .attr("class", "dv-svg")
    .attr("width", width)
    .attr("height", totalHeight)
    .attr("viewBox", `0 0 ${width} ${totalHeight}`)
    .attr("aria-hidden", spec.text.altText ? "true" : null)
    .style("overflow", "visible");
  const plot = svg.append("g").attr("transform", `translate(${plotLeft},${TOP_SPACE})`);
  drawYAxis(plot, y, { width: plotWidth, format: spec.format, theme, tickCount, fontFamily: font, labelGap: AXIS_GAP });

  const hidden = new Set(opts.hideValues);
  // Values print on every column or none, so a few never appear alone.
  const valueRoom = (inner ? inner.bandwidth() : band) + 6;
  const valuesFit = rows.every((r) =>
    (stacked ? [stackRow(r, series).total] : series.map((c) => numberOf(r, c) ?? 0)).every((v) => textWidth(fmt(v), valueSize, font, 600) <= valueRoom),
  );
  const tooltip = spec.tooltips === false ? null : createTooltip(container);

  const group = plot
    .append("g")
    .attr("class", "dv-columns")
    .selectAll("g")
    .data(rows.map((row, i) => ({ row, i, label: labels[i] })))
    .join("g")
    .attr("class", "dv-bar")
    .attr("aria-label", (d) =>
      multi ? `${d.label}: ${series.map((c) => `${c} ${fmt(numberOf(d.row, c) ?? 0)}`).join(", ")}` : `${d.label}: ${fmt(numberOf(d.row, series[0]) ?? 0)}`,
    );

  group
    .append("rect")
    .attr("class", "dv-hit")
    .attr("x", (d) => (x(String(d.i)) ?? 0) - (x.step() - band) / 2)
    .attr("y", 0)
    .attr("width", x.step())
    .attr("height", plotHeight)
    .attr("fill", "transparent");

  group.each(function (d) {
    const g = select(this);
    const left = x(String(d.i)) ?? 0;
    const showValue = valuesFit && opts.showValues && !hidden.has(d.label);
    const value = (v: number, cx: number, top: number, bottom: number, _room: number) => {
      const text = fmt(v);
      if (!showValue) return;
      g.append("text")
        .attr("class", "dv-value")
        .attr("x", cx)
        .attr("y", v < base ? bottom + valueSize + 3 : top - 5)
        .attr("text-anchor", "middle")
        .attr("font-family", font)
        .attr("font-size", valueSize)
        .attr("font-weight", 600)
        .attr("fill", theme.colors.text)
        .text(text);
    };

    if (stacked) {
      const s = stackRow(d.row, series);
      for (const seg of s.segments) {
        const y0 = y(seg.start);
        const y1 = y(seg.end);
        g.append("rect")
          .attr("class", "dv-mark")
          .attr("x", left)
          .attr("y", Math.min(y0, y1))
          .attr("width", band)
          .attr("height", Math.abs(y1 - y0))
          .attr("fill", keyed[seg.index].color)
          .attr("stroke", theme.colors.surface)
          .attr("stroke-width", 1);
      }
      value(s.total, left + band / 2, y(s.positive), y(s.negative), band);
      return;
    }

    series.forEach((c, i) => {
      const v = numberOf(d.row, c);
      if (v === null) return;
      const colLeft = inner ? left + (inner(c) ?? 0) : left;
      const colWidth = inner ? inner.bandwidth() : band;
      const y0 = y(base);
      const y1 = y(v);
      g.append("path")
        .attr("class", "dv-mark")
        .attr("d", columnPath(colLeft, colWidth, y0, y1, v >= base))
        .attr("fill", multi ? keyed[i].color : singleFill(d.label));
      value(v, colLeft + colWidth / 2, Math.min(y0, y1), Math.max(y0, y1), colWidth);
    });
  });

  // Category labels under the axis.
  const labelGroup = plot.append("g").attr("class", "dv-x-labels").attr("aria-hidden", "true");
  rows.forEach((_, i) => {
    const cx = (x(String(i)) ?? 0) + band / 2;
    const text = labelGroup
      .append("text")
      .attr("text-anchor", angled ? "end" : "middle")
      .attr("font-family", font)
      .attr("font-size", labelSize)
      .attr("fill", theme.colors.text)
      .attr("font-weight", !multi && highlight.has(labels[i]) ? 600 : 400);
    if (angled) {
      const ty = plotHeight + 8;
      text
        .attr("transform", `translate(${cx + labelSize * 0.35},${ty}) rotate(${-ANGLE})`)
        .attr("dy", "0.71em")
        .text(labelLines[i][0]);
      if (labelLines[i][0] !== labels[i]) text.append("title").text(labels[i]);
      return;
    }
    labelLines[i].forEach((line, j) => {
      text
        .append("tspan")
        .attr("x", cx)
        .attr("y", plotHeight + 6 + (j + 1) * LABEL_LINE - 3)
        .text(line);
    });
  });

  if (tooltip) {
    group
      .attr("tabindex", 0)
      .on("pointerenter focus", function (_event, d) {
        const node = this as SVGGElement;
        const marks = node.querySelectorAll(".dv-mark");
        const anchor = marks[marks.length - 1] ?? node;
        const rowsOut = multi
          ? keyed.map((k) => ({ name: k.name, color: k.color, value: fmt(numberOf(d.row, k.name) ?? 0) }))
          : [{ value: fmt(numberOf(d.row, series[0]) ?? 0) }];
        if (stacked) rowsOut.push({ name: "Total", color: "", value: fmt(stackRow(d.row, series).total) });
        tooltip.show(anchor, d.label, rowsOut, { gap: 12, overflow: "flip" });
      })
      .on("pointerleave blur", () => tooltip.hide());
  }
}
