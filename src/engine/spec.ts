import { numericColumns, textColumns } from "./data";
import type { GraphicSpec, Highlight, Row } from "./types";
import { ENGINE_VERSION } from "./version";

/** A blank bar-chart spec with sensible news defaults. */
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
    bar: { labelColumn: "", valueColumn: "", sort: "none", highlight: [], showValues: true, hideValues: [], min: null, max: null },
    dataDownload: true,
    tooltips: true,
    ...partial,
  };
}

/** Pick label and value columns for new data, keeping current choices when they still exist. */
export function withData(spec: GraphicSpec, columns: string[], rows: Row[]): GraphicSpec {
  const nums = numericColumns(columns, rows);
  const texts = textColumns(columns, rows);
  const keep = (current: string, options: string[], fallback: string) => (options.includes(current) ? current : fallback);
  const labelColumn = keep(spec.bar.labelColumn, columns, texts[0] ?? columns[0] ?? "");
  return {
    ...spec,
    columns,
    data: rows,
    bar: {
      ...spec.bar,
      labelColumn,
      valueColumn: keep(spec.bar.valueColumn, nums, nums[0] ?? ""),
      highlight: spec.bar.highlight.filter((h) => rows.some((r) => String(r[labelColumn]) === h.label)),
      hideValues: (spec.bar.hideValues ?? []).filter((h) => rows.some((r) => String(r[labelColumn]) === h)),
    },
  };
}

/**
 * Bring a spec saved by an older engine up to the current format.
 * 0.1: highlight was a list of labels, all drawn in the first color.
 * 0.2: no per-bar value hiding (hideValues); the description was called "chatter"
 *      and the topline was called "kicker".
 */
export function upgradeSpec(spec: GraphicSpec): GraphicSpec {
  const raw = (spec.bar?.highlight ?? []) as unknown[];
  const highlight: Highlight[] = raw.map((h) => (typeof h === "string" ? { label: h, color: 0 } : (h as Highlight)));
  const text = { ...spec.text } as GraphicSpec["text"] & { chatter?: string; kicker?: string };
  if (text.chatter && !text.description) text.description = text.chatter;
  if (text.kicker && !text.topline) text.topline = text.kicker;
  delete text.chatter;
  delete text.kicker;
  return { ...spec, tooltips: spec.tooltips ?? true, text, bar: { ...spec.bar, highlight, hideValues: spec.bar?.hideValues ?? [] } };
}

/** Check a spec loaded from a file before rendering it. Returns problems in plain words. */
export function validateSpec(value: unknown): string[] {
  const problems: string[] = [];
  const spec = value as Partial<GraphicSpec> | null;
  if (!spec || typeof spec !== "object") return ["The file is not a graphic."];
  if (typeof spec.engineVersion !== "string") problems.push("Missing engine version.");
  if (spec.type !== "bar") problems.push(`Unknown chart type: ${String(spec.type)}.`);
  if (!Array.isArray(spec.data)) problems.push("Missing data rows.");
  if (!Array.isArray(spec.columns)) problems.push("Missing column list.");
  if (!spec.bar || typeof spec.bar.valueColumn !== "string") problems.push("Missing bar settings.");
  return problems;
}
