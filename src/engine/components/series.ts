import { paletteColors } from "../theme";
import type { GraphicSpec, Row, Theme } from "../types";

/** Series names with their colors, in palette order. Colors follow the series, never its rank. */
export function seriesColors(spec: GraphicSpec, theme: Theme): { name: string; color: string }[] {
  const colors = paletteColors(theme, spec.palette);
  return spec.valueColumns.map((name, i) => ({ name, color: colors[i % colors.length] }));
}

export function categoryOf(row: Row, column: string): string {
  const v = row[column];
  return v === null || v === undefined ? "" : String(v);
}

export function numberOf(row: Row, column: string): number | null {
  const v = row[column];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
