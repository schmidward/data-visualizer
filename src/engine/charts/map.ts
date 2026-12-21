import {
  extent,
  geoConicEqualArea,
  geoBounds,
  geoMercator,
  geoPath,
  interpolateLab,
  lab,
  max as d3max,
  piecewise,
  quantize,
  scaleQuantile,
  scaleQuantize,
  scaleSqrt,
  select,
  type GeoProjection,
} from "d3";
import { textWidth } from "../components/measure";
import { categoryOf, numberOf, seriesColors } from "../components/series";
import { createTooltip, type TooltipRow } from "../components/tooltip";
import { formatNumber } from "../format";
import { featureValue, normalizeKey } from "../geo";
import { paletteColors } from "../theme";
import type { GeoFeature, GraphicSpec, Row, Theme } from "../types";
import { NARROW_BREAKPOINT } from "./bar";

const LEGEND_HEIGHT = 44;
let patternCount = 0;
const LABEL_SIZE = 12;

interface Placed {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Static map drawn from a boundary file. "choropleth" colors areas by a value
 * in stepped shades of one hue; "outline" grays every area and colors chosen
 * ones; "dots" places a dot per row from latitude and longitude, over the
 * boundary when there is one.
 */
export function renderMap(container: HTMLElement, spec: GraphicSpec, width: number, theme: Theme): void {
  const opts = spec.map;
  const features = opts.boundary?.features ?? [];
  const narrow = width < NARROW_BREAKPOINT;
  const font = theme.fonts.sans;
  const palette = paletteColors(theme, spec.palette);
  const fmt = (v: number) => formatNumber(v, spec.format);
  const valueCol = spec.valueColumns[0];
  const name = (f: GeoFeature) => featureValue(f, opts.nameProperty || opts.joinProperty) || "Unnamed area";

  // Rows by join key, for areas.
  const rowsByKey = new Map<string, Row>();
  if (opts.kind !== "dots" && spec.categoryColumn && opts.joinProperty) {
    for (const r of spec.data) {
      const key = normalizeKey(r[spec.categoryColumn]);
      if (key && !rowsByKey.has(key)) rowsByKey.set(key, r);
    }
  }
  const rowFor = (f: GeoFeature) => rowsByKey.get(normalizeKey(featureValue(f, opts.joinProperty)));

  // Dots: rows with usable coordinates.
  const dots =
    opts.kind === "dots"
      ? spec.data.flatMap((row) => {
          const lat = numberOf(row, opts.latColumn);
          const lon = numberOf(row, opts.lonColumn);
          return lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [{ row, lat, lon }] : [];
        })
      : [];
  if (!features.length && !dots.length) return;

  // Projection fit to the shapes (or the dots when there's no boundary).
  const fitTarget = features.length
    ? ({ type: "FeatureCollection", features } as GeoJSON.FeatureCollection)
    : ({ type: "MultiPoint", coordinates: dots.map((d) => [d.lon, d.lat]) } as GeoJSON.MultiPoint);
  const maxHeight = narrow ? Math.round(width * 1.2) : Math.round(Math.min(width * 0.75, 560));
  const fit = (room: number) => {
    const projection = pickProjection(fitTarget);
    projection.fitWidth(room - 2, fitTarget);
    let [[, top], [, bottom]] = geoPath(projection).bounds(fitTarget);
    if (bottom - top > maxHeight) {
      projection.fitSize([room - 2, maxHeight], fitTarget);
      [[, top], [, bottom]] = geoPath(projection).bounds(fitTarget);
    }
    projection.translate([projection.translate()[0] + 1, projection.translate()[1] - top + 1]);
    const path = geoPath(projection);
    const [[left], [right]] = path.bounds(fitTarget);
    return { projection, path, mapHeight: Math.ceil(bottom - top) + 2, left, right };
  };
  let { projection, path, mapHeight, left: mapLeft, right: mapRight } = fit(width);

  // Outline labels that don't fit inside their area go in a column beside the map.
  const labelWeight = 600;
  const highlighted = opts.kind === "outline" && opts.labels ? features.filter((f) => opts.highlight.some((h) => h.label === name(f))) : [];
  const fitsInside = (f: GeoFeature) => {
    const [[x0, y0], [x1, y1]] = path.bounds(f as GeoJSON.Feature);
    return textWidth(name(f), LABEL_SIZE, font, labelWeight) <= x1 - x0 - 6 && y1 - y0 >= LABEL_SIZE + 4;
  };
  let callouts = highlighted.filter((f) => !fitsInside(f));
  let calloutX = 0;
  if (callouts.length) {
    const columnWidth = (d3max(callouts, (f) => textWidth(name(f), LABEL_SIZE, font, labelWeight)) ?? 0) + 24;
    if (width - mapRight < columnWidth) {
      // Make room on the right by drawing the map narrower and flush left.
      ({ projection, path, mapHeight, left: mapLeft, right: mapRight } = fit(Math.max(width - columnWidth, width * 0.55)));
      const shift = -mapLeft + 1;
      projection.translate([projection.translate()[0] + shift, projection.translate()[1]]);
      path = geoPath(projection);
      mapRight += shift;
      callouts = highlighted.filter((f) => !fitsInside(f));
    }
    calloutX = Math.min(mapRight + 16, width - columnWidth + 16);
  }

  // Choropleth colors: stepped shades of the palette's first color.
  let fillFor: (f: GeoFeature) => string = () => theme.colors.grid;
  let legend: ((svg: SVGGElement) => void) | null = null;
  const patternId = `dv-nodata-${++patternCount}`;
  const missing = `url(#${patternId})`;
  if (opts.kind === "choropleth" && valueCol) {
    const values = features.map((f) => (rowFor(f) ? numberOf(rowFor(f)!, valueCol) : null)).filter((v): v is number => v !== null);
    if (values.length) {
      const steps = Math.min(Math.max(Math.round(opts.steps) || 5, 3), 7);
      const ramp = sequentialRamp(palette[0], steps);
      const [lo, hi] = extent(values) as [number, number];
      const scale = opts.breaks === "quantile" ? scaleQuantile<string>().domain(values).range(ramp) : scaleQuantize<string>().domain([lo, hi === lo ? lo + 1 : hi]).range(ramp);
      const thresholds = "quantiles" in scale ? scale.quantiles() : scale.thresholds();
      const anyMissing = features.some((f) => !rowFor(f) || numberOf(rowFor(f)!, valueCol) === null);
      fillFor = (f) => {
        const r = rowFor(f);
        const v = r ? numberOf(r, valueCol) : null;
        return v === null ? missing : scale(v);
      };
      legend = (g) => drawStepLegend(g, ramp, [lo, ...thresholds, hi], { width, narrow, font, theme, fmt, missing: anyMissing ? missing : null });
    }
  } else if (opts.kind === "outline") {
    const colorOf = new Map(opts.highlight.map((h) => [h.label, palette[h.color % palette.length]]));
    fillFor = (f) => colorOf.get(name(f)) ?? theme.colors.grid;
  }

  const legendSpace = legend ? LEGEND_HEIGHT : 0;
  const totalHeight = legendSpace + mapHeight;
  const svg = select(container)
    .append("svg")
    .attr("class", "dv-svg dv-map")
    .attr("width", width)
    .attr("height", totalHeight)
    .attr("viewBox", `0 0 ${width} ${totalHeight}`)
    .attr("aria-hidden", spec.text.altText ? "true" : null);
  const pattern = svg
    .append("defs")
    .append("pattern")
    .attr("id", patternId)
    .attr("width", 6)
    .attr("height", 6)
    .attr("patternUnits", "userSpaceOnUse")
    .attr("patternTransform", "rotate(45)");
  pattern.append("rect").attr("width", 6).attr("height", 6).attr("fill", theme.colors.surface);
  pattern.append("rect").attr("width", 2).attr("height", 6).attr("fill", theme.colors.muted);
  if (legend) legend(svg.append("g").attr("class", "dv-map-legend").node()!);
  const plot = svg.append("g").attr("transform", `translate(0,${legendSpace})`);

  const tooltip = spec.tooltips === false ? null : createTooltip(container);
  const tooltipRows = (row: Row | undefined): TooltipRow[] => {
    if (!row || !spec.valueColumns.length) return row || opts.kind === "outline" ? [] : [{ value: "No data" }];
    if (spec.valueColumns.length === 1) {
      const v = numberOf(row, valueCol);
      return [{ value: v === null ? "No data" : fmt(v) }];
    }
    return spec.valueColumns.map((c) => {
      const v = numberOf(row, c);
      return { name: c, value: v === null ? "No data" : fmt(v) };
    });
  };
  const pointerRect = (event: PointerEvent) => new DOMRect(event.clientX, event.clientY, 0, 0);

  // Areas.
  const areas = plot
    .append("g")
    .attr("class", "dv-areas")
    .selectAll("path")
    .data(features)
    .join("path")
    .attr("class", "dv-area")
    .attr("d", (f) => path(f as GeoJSON.Feature) ?? "")
    .attr("fill", (f) => fillFor(f))
    .attr("stroke", theme.colors.surface)
    .attr("stroke-width", opts.kind === "dots" ? 1 : 0.75)
    .attr("stroke-linejoin", "round")
    .attr("aria-label", (f) => {
      const rows = tooltipRows(rowFor(f));
      return rows.length ? `${name(f)}: ${rows.map((r) => (r.name ? `${r.name} ${r.value}` : r.value)).join(", ")}` : name(f);
    });
  if (opts.kind === "dots") areas.attr("fill", theme.colors.grid);

  // A hover outline drawn on top, so the edge shows on every side of the area.
  const hover = plot.append("path").attr("class", "dv-area-hover").attr("fill", "none").attr("stroke", theme.colors.text).attr("stroke-width", 1.5).attr("pointer-events", "none");

  if (tooltip && opts.kind !== "dots") {
    areas
      .attr("tabindex", 0)
      .on("pointermove", function (event: PointerEvent, f) {
        hover.attr("d", (this as SVGPathElement).getAttribute("d"));
        tooltip.show(pointerRect(event), name(f), tooltipRows(rowFor(f)), { gap: 14, overflow: "flip" });
      })
      .on("focus", function (_event, f) {
        hover.attr("d", (this as SVGPathElement).getAttribute("d"));
        tooltip.show(this as Element, name(f), tooltipRows(rowFor(f)), { gap: 8, overflow: "flip" });
      })
      .on("pointerleave blur", () => {
        hover.attr("d", null);
        tooltip.hide();
      });
  }

  const placed: Placed[] = [];
  const labels = plot.append("g").attr("class", "dv-map-labels").attr("aria-hidden", "true");
  const tryLabel = (text: string, x: number, y: number, anchor: "middle" | "start" | "end", weight = labelWeight): boolean => {
    const w = textWidth(text, LABEL_SIZE, font, weight);
    const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x;
    const box = { x0: x0 - 2, y0: y - LABEL_SIZE, x1: x0 + w + 2, y1: y + 3 };
    if (box.x0 < 0 || box.x1 > width || box.y0 < 0 || box.y1 > mapHeight) return false;
    if (placed.some((p) => p.x0 < box.x1 && box.x0 < p.x1 && p.y0 < box.y1 && box.y0 < p.y1)) return false;
    placed.push(box);
    labels
      .append("text")
      .attr("x", x)
      .attr("y", y)
      .attr("text-anchor", anchor)
      .attr("font-family", font)
      .attr("font-size", LABEL_SIZE)
      .attr("font-weight", weight)
      .attr("fill", theme.colors.text)
      .attr("stroke", theme.colors.surface)
      .attr("stroke-width", 3)
      .attr("stroke-linejoin", "round")
      .attr("paint-order", "stroke")
      .text(text);
    return true;
  };

  // Dots, largest first so small ones stay visible on top.
  if (dots.length) {
    const sizeCol = opts.sizeColumn;
    const sizes = sizeCol ? dots.map((d) => Math.abs(numberOf(d.row, sizeCol) ?? 0)) : [];
    const radius = sizeCol
      ? scaleSqrt()
          .domain([0, d3max(sizes) || 1])
          .range([0, narrow ? 16 : 24])
      : () => (narrow ? 4.5 : 5.5);
    const placedDots = dots
      .map((d) => {
        const [x, y] = projection([d.lon, d.lat]) ?? [NaN, NaN];
        const r = Math.max(sizeCol ? radius(Math.abs(numberOf(d.row, sizeCol) ?? 0)) : radius(0), 3);
        return { ...d, x, y, r, label: categoryOf(d.row, spec.categoryColumn) };
      })
      .filter((d) => Number.isFinite(d.x) && Number.isFinite(d.y))
      .sort((a, b) => b.r - a.r);
    const color = seriesColors(spec, theme)[0]?.color ?? palette[0];
    const highlight = new Map(opts.highlight.map((h) => [h.label, palette[h.color % palette.length]]));
    const dotFill = (label: string) => (highlight.size ? (highlight.get(label) ?? theme.colors.muted) : color);
    const marks = plot
      .append("g")
      .attr("class", "dv-dots")
      .selectAll("circle")
      .data(placedDots)
      .join("circle")
      .attr("class", "dv-dot")
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", (d) => d.r)
      .attr("fill", (d) => dotFill(d.label))
      .attr("fill-opacity", sizeCol ? 0.85 : 1)
      .attr("stroke", theme.colors.surface)
      .attr("stroke-width", 1.5)
      .attr("aria-label", (d) => {
        const rows = tooltipRows(d.row);
        return `${d.label}: ${rows.map((r) => (r.name ? `${r.name} ${r.value}` : r.value)).join(", ")}`;
      });
    if (tooltip) {
      marks
        .attr("tabindex", 0)
        .on("pointerenter focus", function (_event, d) {
          tooltip.show(this as Element, d.label, tooltipRows(d.row), { gap: 10, overflow: "flip" });
        })
        .on("pointerleave blur", () => tooltip.hide());
    }
    if (opts.labels) {
      // Highlighted dots get labels first, then the biggest.
      const order = [...placedDots].sort((a, b) => Number(highlight.has(b.label)) - Number(highlight.has(a.label)) || b.r - a.r);
      // Labels may not cover any dot.
      for (const d of placedDots) placed.push({ x0: d.x - d.r, y0: d.y - d.r, x1: d.x + d.r, y1: d.y + d.r });
      for (const d of order) {
        if (!d.label || (highlight.size && !highlight.has(d.label))) continue;
        const own = placed.findIndex((p) => p.x0 === d.x - d.r && p.y0 === d.y - d.r);
        const [mine] = own >= 0 ? placed.splice(own, 1) : [];
        // Right, then left, then above, then below the dot.
        void (
          tryLabel(d.label, d.x + d.r + 4, d.y + 4, "start") ||
          tryLabel(d.label, d.x - d.r - 4, d.y + 4, "end") ||
          tryLabel(d.label, d.x, d.y - d.r - 4, "middle") ||
          tryLabel(d.label, d.x, d.y + d.r + LABEL_SIZE + 2, "middle")
        );
        if (mine) placed.push(mine);
      }
    }
  } else if (highlighted.length) {
    for (const f of highlighted) {
      if (callouts.includes(f)) continue;
      const [x, y] = path.centroid(f as GeoJSON.Feature);
      if (Number.isFinite(x)) tryLabel(name(f), x, y + 4, "middle");
    }
    // Callouts: stacked beside the map, each near its area's height, with a leader line.
    const gap = LABEL_SIZE + 6;
    const items = callouts
      .map((f) => ({ f, c: path.centroid(f as GeoJSON.Feature) }))
      .filter((d) => Number.isFinite(d.c[0]))
      .sort((a, b) => a.c[1] - b.c[1]);
    const ys = items.map((d) => d.c[1] + 4);
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
    const overflow = (ys[ys.length - 1] ?? 0) - (mapHeight - 4);
    if (overflow > 0) for (let i = 0; i < ys.length; i++) ys[i] -= overflow;
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
    const leaders = plot.append("g").attr("class", "dv-map-leaders").attr("aria-hidden", "true");
    items.forEach((d, i) => {
      leaders
        .append("polyline")
        .attr("points", `${d.c[0]},${d.c[1]} ${calloutX - 10},${ys[i] - 4} ${calloutX - 4},${ys[i] - 4}`)
        .attr("fill", "none")
        .attr("stroke", theme.colors.text)
        .attr("stroke-width", 1);
      leaders.append("circle").attr("cx", d.c[0]).attr("cy", d.c[1]).attr("r", 2).attr("fill", theme.colors.text);
      placed.length = 0; // callouts never collide with inside labels; they have their own column
      tryLabel(name(d.f), calloutX, ys[i], "start");
    });
  }
}

/** Mercator for cities and states; an equal-area conic for anything wider. */
function pickProjection(target: GeoJSON.GeoJsonObject): GeoProjection {
  const [[x0, y0], [x1, y1]] = geoBounds(target as GeoJSON.FeatureCollection);
  const span = x1 - x0;
  if (span < 12 && span >= 0) return geoMercator();
  const lat0 = y0 + (y1 - y0) / 6;
  const lat1 = y1 - (y1 - y0) / 6;
  return geoConicEqualArea()
    .parallels([lat0, lat1])
    .rotate([-(x0 + span / 2), 0]);
}

/** Light-to-dark steps of one hue. The lightest step stays visible on white. */
export function sequentialRamp(color: string, steps: number): string[] {
  const base = lab(color);
  const light = lab(Math.min(base.l + (95 - base.l) * 0.85, 94), base.a * 0.18, base.b * 0.18);
  const dark = lab(Math.max(base.l - 28, 18), base.a * 0.9, base.b * 0.9);
  return quantize(piecewise(interpolateLab, [light.formatHex(), color, dark.formatHex()]), steps);
}

function drawStepLegend(
  node: SVGGElement,
  ramp: string[],
  stops: number[],
  o: { width: number; narrow: boolean; font: string; theme: Theme; fmt: (v: number) => string; missing: string | null },
): void {
  const g = select(node);
  const missingWidth = o.missing ? 70 : 0;
  const barWidth = Math.min(o.narrow ? o.width - missingWidth - 8 : 320, o.width - missingWidth - 8);
  const step = barWidth / ramp.length;
  const y = 4;
  ramp.forEach((c, i) => {
    g.append("rect")
      .attr("x", i * step)
      .attr("y", y)
      .attr("width", step - 2)
      .attr("height", 12)
      .attr("fill", c);
  });
  // Labels at each break; thin them out if they would collide.
  const labels = stops.map((v) => o.fmt(v));
  const widest = d3max(labels, (l) => textWidth(l, 11, o.font)) ?? 0;
  const every = Math.max(1, Math.ceil((widest + 6) / step));
  labels.forEach((text, i) => {
    if (i % every !== 0 && i !== labels.length - 1) return;
    if (i === labels.length - 1 && i % every !== 0 && (labels.length - 1) % every < every / 2) return;
    const x = i * step - (i === labels.length - 1 ? 2 : 0);
    g.append("text")
      .attr("x", x)
      .attr("y", y + 28)
      .attr("text-anchor", i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle")
      .attr("font-family", o.font)
      .attr("font-size", 11)
      .attr("fill", o.theme.colors.textMuted)
      .text(text);
  });
  if (o.missing) {
    const x = barWidth + 16;
    g.append("rect").attr("x", x).attr("y", y).attr("width", 18).attr("height", 12).attr("fill", o.missing).attr("stroke", o.theme.colors.muted).attr("stroke-width", 0.5);
    g.append("text")
      .attr("x", x)
      .attr("y", y + 28)
      .attr("font-family", o.font)
      .attr("font-size", 11)
      .attr("fill", o.theme.colors.textMuted)
      .text("No data");
  }
}
