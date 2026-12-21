import { extent, line as d3line, max as d3max, min as d3min, pointer, scaleLinear, scaleUtc, select } from "d3";
import { drawYAxis, yAxisLabelWidth } from "../components/axis";
import { buildLegend } from "../components/legend";
import { textWidth, wrapLines } from "../components/measure";
import { categoryOf, numberOf, seriesColors } from "../components/series";
import { createTooltip } from "../components/tooltip";
import { formatNumber } from "../format";
import type { GraphicSpec, Theme } from "../types";
import { formatX, formatXTick, inspectX } from "../xvalues";
import { NARROW_BREAKPOINT } from "./bar";

const TOP_SPACE = 16;
const X_AXIS_SPACE = 26;
const AXIS_GAP = 8;
const END_LABEL_GAP = 8;
const END_LABEL_LINE = 16;
const NOTE_WIDTH = 150;

interface Point {
  index: number;
  x: number;
  y: number;
  value: number;
}

/**
 * Line chart over dates, numbers (such as years) or text labels. Lines are
 * named at their right ends when there's room, otherwise in a key. A crosshair
 * tooltip reads out every series at the nearest x, by mouse or arrow keys.
 */
export function renderLine(container: HTMLElement, spec: GraphicSpec, width: number, theme: Theme): void {
  const { categoryColumn: catCol, valueColumns: series, line: opts } = spec;
  const font = theme.fonts.sans;
  const narrow = width < NARROW_BREAKPOINT;
  const fmt = (v: number) => formatNumber(v, spec.format);
  const keyed = seriesColors(spec, theme);
  const multi = series.length > 1;
  const tickCount = narrow ? 4 : 5;

  // Order rows along x; text categories keep data order.
  const info = inspectX(spec.data.map((r) => r[catCol] ?? null));
  const order = spec.data
    .map((row, i) => ({ row, xv: info.values[i] }))
    .filter((d) => Number.isFinite(d.xv) && series.some((c) => numberOf(d.row, c) !== null));
  if (info.kind !== "text") order.sort((a, b) => a.xv - b.xv);
  const rows = order.map((d) => d.row);
  const xs = order.map((d, i) => (info.kind === "text" ? i : d.xv));

  // Y domain: fit the data; include zero when the data sits close to it.
  const all = rows.flatMap((r) => series.map((c) => numberOf(r, c))).filter((v): v is number => v !== null);
  let lo = d3min(all) ?? 0;
  let hi = d3max(all) ?? 1;
  if (lo > 0 && lo < (hi - lo) * 0.5) lo = 0;
  if (hi < 0 && -hi < (hi - lo) * 0.5) hi = 0;
  lo = opts.min ?? lo;
  hi = opts.max ?? hi;

  // End labels: name (and last value) beside each line's last point.
  const lastPoint = series.map((c) => {
    for (let i = rows.length - 1; i >= 0; i--) {
      const v = numberOf(rows[i], c);
      if (v !== null) return { i, v };
    }
    return null;
  });
  const endText = series.map((c, s) => {
    const last = lastPoint[s];
    if (!last) return "";
    return multi ? `${c} ${fmt(last.v)}` : fmt(last.v);
  });
  const endWidth = (d3max(endText, (t) => textWidth(t, 13, font, 600)) ?? 0) + END_LABEL_GAP;
  const useEnd = opts.labels === "end" && endWidth < width * (narrow ? 0.38 : 0.3);
  if (multi && !useEnd) container.append(buildLegend(keyed, "line"));

  const plotHeight = narrow ? 220 : Math.round(Math.min(Math.max(width * 0.42, 240), 380));
  const y = scaleLinear().domain([lo, hi === lo ? lo + 1 : hi]).range([plotHeight, 0]).nice(tickCount);
  const axisWidth = yAxisLabelWidth(y, spec.format, tickCount, (s) => textWidth(s, 12, font));
  const plotLeft = Math.ceil(axisWidth) + AXIS_GAP;
  const firstLabel = formatXTick(xs[0] ?? 0, info, true);
  const rightPad = useEnd ? endWidth : Math.max(textWidth(firstLabel, 12, font) / 2, 8);
  const plotWidth = Math.max(width - plotLeft - rightPad, 60);

  const [xMin, xMax] = extent(xs) as [number, number];
  const span = xMax === xMin ? 1 : xMax - xMin;
  const x =
    info.kind === "date"
      ? scaleUtc().domain([new Date(xMin), new Date(xMin + span)]).range([0, plotWidth])
      : scaleLinear().domain([xMin, xMin + span]).range([0, plotWidth]);
  const xPos = (v: number) => x(v as never) as number;

  const totalHeight = TOP_SPACE + plotHeight + X_AXIS_SPACE;
  const svg = select(container)
    .append("svg")
    .attr("class", "dv-svg")
    .attr("width", width)
    .attr("height", totalHeight)
    .attr("viewBox", `0 0 ${width} ${totalHeight}`)
    .attr("aria-hidden", spec.text.altText ? "true" : null);
  const plot = svg.append("g").attr("transform", `translate(${plotLeft},${TOP_SPACE})`);
  drawYAxis(plot, y, { width: plotWidth, format: spec.format, theme, tickCount, fontFamily: font, labelGap: AXIS_GAP });

  // X axis ticks: dates and numbers from the scale; text labels thinned to fit.
  const xAxis = plot.append("g").attr("class", "dv-x-axis").attr("aria-hidden", "true").attr("transform", `translate(0,${plotHeight})`);
  let ticks: number[];
  if (info.kind === "date") {
    ticks = (x as ReturnType<typeof scaleUtc>).ticks(narrow ? 4 : 6).map((d) => d.getTime());
  } else if (info.kind === "number") {
    ticks = (x as ReturnType<typeof scaleLinear>).ticks(narrow ? 4 : 6).filter((t) => info.precision !== "year" || Number.isInteger(t));
  } else {
    const widest = d3max(rows, (r) => textWidth(categoryOf(r, catCol), 12, font)) ?? 0;
    const step = Math.max(1, Math.ceil((widest + 12) / (plotWidth / Math.max(rows.length - 1, 1))));
    ticks = xs.filter((_, i) => i % step === 0);
  }
  ticks.forEach((t, i) => {
    const label = info.kind === "text" ? categoryOf(rows[t], catCol) : formatXTick(t, info, i === 0);
    xAxis.append("line").attr("x1", xPos(t)).attr("x2", xPos(t)).attr("y1", 0).attr("y2", 5).attr("stroke", theme.colors.axis);
    xAxis
      .append("text")
      .attr("x", xPos(t))
      .attr("y", 19)
      .attr("text-anchor", "middle")
      .attr("font-family", font)
      .attr("font-size", 12)
      .attr("fill", theme.colors.textMuted)
      .text(label);
  });

  // Lines (gaps where data is missing), optional dots.
  const pointsFor = (c: string): Point[] =>
    rows.flatMap((r, i) => {
      const v = numberOf(r, c);
      return v === null ? [] : [{ index: i, x: xPos(xs[i]), y: y(v), value: v }];
    });
  /** Points every few pixels along every drawn line, for keeping notes clear of them. */
  const sampleLines = (): [number, number][] =>
    series.flatMap((c) => {
      const pts = pointsFor(c);
      const out: [number, number][] = [];
      pts.forEach((p, k) => {
        const q = pts[k + 1];
        out.push([p.x, p.y]);
        if (!q || q.index !== p.index + 1) return;
        const steps = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 3);
        for (let t = 1; t < steps; t++) out.push([p.x + ((q.x - p.x) * t) / steps, p.y + ((q.y - p.y) * t) / steps]);
      });
      return out;
    });
  const linesG = plot.append("g").attr("class", "dv-lines");
  series.forEach((c, s) => {
    const color = keyed[s].color;
    const path = d3line<number | null>()
      .defined((v) => v !== null)
      .x((_, i) => xPos(xs[i]))
      .y((v) => y(v as number));
    linesG
      .append("path")
      .attr("class", "dv-line")
      .attr("d", path(rows.map((r) => numberOf(r, c))) ?? "")
      .attr("fill", "none")
      .attr("stroke", color)
      .attr("stroke-width", 2.5)
      .attr("stroke-linejoin", "round")
      .attr("stroke-linecap", "round");
    if (opts.dots) {
      linesG
        .append("g")
        .selectAll("circle")
        .data(pointsFor(c))
        .join("circle")
        .attr("cx", (p) => p.x)
        .attr("cy", (p) => p.y)
        .attr("r", 3)
        .attr("fill", color)
        .attr("stroke", theme.colors.surface)
        .attr("stroke-width", 1.5);
    }
  });

  // End labels, nudged apart so they never overlap.
  if (useEnd) {
    const placed = series
      .map((_, s) => (lastPoint[s] ? { s, text: endText[s], y: y(lastPoint[s]!.v), x: xPos(xs[lastPoint[s]!.i]) } : null))
      .filter((p): p is { s: number; text: string; y: number; x: number } => p !== null)
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i++) placed[i].y = Math.max(placed[i].y, placed[i - 1].y + END_LABEL_LINE);
    const overflow = placed.length ? placed[placed.length - 1].y - plotHeight : 0;
    if (overflow > 0) placed.forEach((p) => (p.y -= overflow));
    const labelsG = plot.append("g").attr("class", "dv-end-labels");
    for (const p of placed) {
      labelsG
        .append("circle")
        .attr("cx", p.x)
        .attr("cy", y(lastPoint[p.s]!.v))
        .attr("r", 3.5)
        .attr("fill", keyed[p.s].color)
        .attr("stroke", theme.colors.surface)
        .attr("stroke-width", 1.5);
      labelsG
        .append("text")
        .attr("x", plotWidth + END_LABEL_GAP)
        .attr("y", p.y)
        .attr("dy", "0.35em")
        .attr("font-family", font)
        .attr("font-size", 13)
        .attr("font-weight", 600)
        .attr("fill", theme.colors.text)
        .text(p.text);
    }
  }

  // Annotations: a ringed dot on the point and a short note above it.
  const notes = plot.append("g").attr("class", "dv-annotations");
  const linePoints = opts.annotations.length ? sampleLines() : [];
  for (const note of opts.annotations) {
    const s = series.indexOf(note.series);
    const i = rows.findIndex((r) => categoryOf(r, catCol) === note.x);
    const v = i >= 0 && s >= 0 ? numberOf(rows[i], note.series) : null;
    if (v === null || !note.text.trim()) continue;
    const px = xPos(xs[i]);
    const py = y(v);
    const lines = wrapLines(note.text, NOTE_WIDTH, 12, font);
    const boxWidth = Math.max(...lines.map((l) => textWidth(l, 12, font)));
    const boxHeight = lines.length * 15;
    // Try each corner around the point; keep the one that crosses the fewest line points.
    const options = [
      { rightSide: true, above: true },
      { rightSide: true, above: false },
      { rightSide: false, above: true },
      { rightSide: false, above: false },
    ].map((o) => {
      const left = o.rightSide ? px - 2 : px + 2 - boxWidth;
      const top = o.above ? py - 12 - boxHeight + 4 : py + 22 - 11;
      const fits = left >= -4 && left + boxWidth <= plotWidth + 4 && top >= -4 && top + boxHeight <= plotHeight;
      const hits = linePoints.filter(([qx, qy]) => qx >= left - 3 && qx <= left + boxWidth + 3 && qy >= top - 3 && qy <= top + boxHeight + 3).length;
      return { ...o, score: (fits ? 0 : 10000) + hits };
    });
    const best = options.reduce((a, b) => (b.score < a.score ? b : a));
    const { rightSide, above } = best;
    const anchor = rightSide ? "start" : "end";
    const tx = rightSide ? px - 2 : px + 2;
    const ty0 = above ? py - 12 - (lines.length - 1) * 15 : py + 22;
    notes.append("line").attr("x1", px).attr("x2", px).attr("y1", above ? py - 6 : py + 6).attr("y2", above ? py - 10 : py + 10).attr("stroke", theme.colors.text);
    notes
      .append("circle")
      .attr("cx", px)
      .attr("cy", py)
      .attr("r", 4.5)
      .attr("fill", keyed[s].color)
      .attr("stroke", theme.colors.text)
      .attr("stroke-width", 1.5);
    const text = notes
      .append("text")
      .attr("font-family", font)
      .attr("font-size", 12)
      .attr("fill", theme.colors.text)
      .attr("text-anchor", anchor)
      .attr("stroke", theme.colors.surface)
      .attr("stroke-width", 4)
      .attr("stroke-linejoin", "round")
      .attr("paint-order", "stroke");
    lines.forEach((l, j) => text.append("tspan").attr("x", tx).attr("y", ty0 + j * 15).text(l));
  }

  // Crosshair tooltip, by pointer or arrow keys.
  if (spec.tooltips !== false && rows.length) {
    const tooltip = createTooltip(container);
    const rule = plot.append("line").attr("class", "dv-rule").attr("y1", 0).attr("y2", plotHeight).attr("stroke", theme.colors.axis).attr("visibility", "hidden");
    const dots = plot
      .append("g")
      .selectAll("circle")
      .data(keyed)
      .join("circle")
      .attr("r", 4.5)
      .attr("fill", (k) => k.color)
      .attr("stroke", theme.colors.surface)
      .attr("stroke-width", 2)
      .attr("visibility", "hidden");
    const overlay = plot
      .append("rect")
      .attr("class", "dv-overlay")
      .attr("width", plotWidth)
      .attr("height", plotHeight)
      .attr("fill", "transparent")
      .attr("tabindex", 0)
      .attr("role", "slider")
      .attr("aria-label", "Explore values. Use the left and right arrow keys.");
    let current = -1;
    const showAt = (i: number) => {
      current = Math.max(0, Math.min(rows.length - 1, i));
      const px = xPos(xs[current]);
      rule.attr("x1", px).attr("x2", px).attr("visibility", "visible");
      dots
        .attr("cx", px)
        .attr("cy", (k) => {
          const v = numberOf(rows[current], k.name);
          return v === null ? -100 : y(v);
        })
        .attr("visibility", (k) => (numberOf(rows[current], k.name) === null ? "hidden" : "visible"));
      const title = formatX(xs[current], info, rows[current][catCol]);
      const out = keyed
        .filter((k) => numberOf(rows[current], k.name) !== null)
        .map((k) => ({ name: multi ? k.name : undefined, color: multi ? k.color : undefined, value: fmt(numberOf(rows[current], k.name)!) }));
      const svgBox = (svg.node() as SVGSVGElement).getBoundingClientRect();
      const topVal = Math.min(...out.map((_, j) => y(numberOf(rows[current], keyed[j].name) ?? 0)));
      const rect = new DOMRect(svgBox.left + plotLeft + px, svgBox.top + TOP_SPACE + topVal, 0, 0);
      tooltip.show(rect, title, out, { gap: 14, overflow: "flip" });
      overlay.attr("aria-valuetext", `${title}: ${out.map((o) => (o.name ? `${o.name} ${o.value}` : o.value)).join(", ")}`);
    };
    const nearest = (px: number) => {
      let best = 0;
      xs.forEach((v, i) => {
        if (Math.abs(xPos(v) - px) < Math.abs(xPos(xs[best]) - px)) best = i;
      });
      return best;
    };
    const hide = () => {
      rule.attr("visibility", "hidden");
      dots.attr("visibility", "hidden");
      tooltip.hide();
    };
    overlay
      .on("pointermove", (event) => showAt(nearest(pointer(event)[0])))
      .on("pointerleave", hide)
      .on("focus", () => showAt(current < 0 ? rows.length - 1 : current))
      .on("blur", hide)
      .on("keydown", (event: KeyboardEvent) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          showAt(current + (event.key === "ArrowLeft" ? -1 : 1));
        }
      });
  }
}
