import { numericColumns, textColumns } from "./data";
import type { GraphicSpec, Highlight, MapOptions, Row } from "./types";
import { ENGINE_VERSION } from "./version";

const CHART_TYPES = ["bar", "column", "line", "map"];

export const DEFAULT_MAP: MapOptions = {
  kind: "choropleth",
  boundary: null,
  joinProperty: "",
  nameProperty: "",
  steps: 5,
  breaks: "equal",
  highlight: [],
  labels: true,
  latColumn: "",
  lonColumn: "",
  sizeColumn: "",
};

/** A blank spec with sensible news defaults. */
export function createSpec(partial: Partial<GraphicSpec> = {}): GraphicSpec {
  return {
    engineVersion: ENGINE_VERSION,
    slug: "",
    type: "bar",
    text: {},
    data: [],
    columns: [],
    format: { style: "number", decimals: 0 },
    palette: "harbor",
    categoryColumn: "",
    valueColumns: [],
    bars: { mode: "grouped", sort: "none", highlight: [], showValues: true, hideValues: [], min: null, max: null },
    line: { min: null, max: null, labels: "end", dots: false, annotations: [] },
    map: { ...DEFAULT_MAP },
    dataDownload: true,
    tooltips: true,
    ...partial,
  };
}

/** Pick category and value columns for new data, keeping current choices when they still exist. */
export function withData(spec: GraphicSpec, columns: string[], rows: Row[]): GraphicSpec {
  const nums = numericColumns(columns, rows);
  const texts = textColumns(columns, rows);
  const categoryColumn = columns.includes(spec.categoryColumn) ? spec.categoryColumn : (texts[0] ?? columns[0] ?? "");
  const kept = spec.valueColumns.filter((c) => nums.includes(c) && c !== categoryColumn);
  const valueColumns = kept.length ? kept : nums.filter((c) => c !== categoryColumn).slice(0, 1);
  const categories = new Set(rows.map((r) => String(r[categoryColumn])));
  return {
    ...spec,
    columns,
    data: rows,
    categoryColumn,
    valueColumns,
    bars: {
      ...spec.bars,
      highlight: spec.bars.highlight.filter((h) => categories.has(h.label)),
      hideValues: spec.bars.hideValues.filter((h) => categories.has(h)),
    },
    line: {
      ...spec.line,
      annotations: spec.line.annotations.filter((a) => categories.has(a.x) && valueColumns.includes(a.series)),
    },
  };
}

/**
 * Bring a spec saved by an older engine up to the current format.
 * 0.1: highlight was a list of labels, all drawn in the first color.
 * 0.2: no per-bar value hiding; "description" was "chatter" and "topline" was "kicker".
 * 0.3: bar-only; columns lived in bar.labelColumn / bar.valueColumn.
 * 0.4: no maps; map settings get defaults.
 */
export function upgradeSpec(input: GraphicSpec): GraphicSpec {
  const legacy = input as GraphicSpec & { bar?: Record<string, unknown> };
  const base = createSpec();
  const oldBar = legacy.bar ?? {};
  const bars = { ...base.bars, ...(oldBar as object), ...(input.bars ?? {}) } as GraphicSpec["bars"] & Record<string, unknown>;
  const rawHighlight = (bars.highlight ?? []) as unknown[];
  const highlight: Highlight[] = rawHighlight.map((h) => (typeof h === "string" ? { label: h, color: 0 } : (h as Highlight)));
  delete bars.labelColumn;
  delete bars.valueColumn;

  const text = { ...input.text } as GraphicSpec["text"] & { chatter?: string; kicker?: string };
  if (text.chatter && !text.description) text.description = text.chatter;
  if (text.kicker && !text.topline) text.topline = text.kicker;
  delete text.chatter;
  delete text.kicker;

  const spec: GraphicSpec & { bar?: unknown } = {
    ...base,
    ...input,
    text,
    tooltips: input.tooltips ?? true,
    categoryColumn: input.categoryColumn ?? (oldBar.labelColumn as string) ?? "",
    valueColumns: input.valueColumns ?? (oldBar.valueColumn ? [oldBar.valueColumn as string] : []),
    bars: { ...bars, highlight, hideValues: bars.hideValues ?? [] },
    line: { ...base.line, ...(input.line ?? {}) },
    map: { ...base.map, ...(input.map ?? {}) },
  };
  delete spec.bar;
  return spec;
}

/** Check a spec loaded from a file before rendering it. Returns problems in plain words. */
export function validateSpec(value: unknown): string[] {
  const problems: string[] = [];
  const spec = value as Partial<GraphicSpec> & { bar?: unknown };
  if (!spec || typeof spec !== "object") return ["The file is not a graphic."];
  if (typeof spec.engineVersion !== "string") problems.push("Missing engine version.");
  if (!CHART_TYPES.includes(String(spec.type))) problems.push(`Unknown chart type: ${String(spec.type)}.`);
  if (!Array.isArray(spec.data)) problems.push("Missing data rows.");
  if (!Array.isArray(spec.columns)) problems.push("Missing column list.");
  if (!spec.bars && !spec.bar) problems.push("Missing chart settings.");
  return problems;
}
