import { numberOf } from "../components/series";
import type { BarsOptions, Row } from "../types";

export interface StackSegment {
  index: number;
  series: string;
  value: number;
  start: number;
  end: number;
}

/**
 * Pile a row's values: positives build rightward/upward from zero,
 * negatives build the other way, so mixed signs never overlap.
 */
export function stackRow(row: Row, series: string[]): { segments: StackSegment[]; positive: number; negative: number; total: number } {
  let positive = 0;
  let negative = 0;
  const segments: StackSegment[] = [];
  series.forEach((name, index) => {
    const value = numberOf(row, name);
    if (value === null || value === 0) return;
    if (value > 0) {
      segments.push({ index, series: name, value, start: positive, end: positive + value });
      positive += value;
    } else {
      segments.push({ index, series: name, value, start: negative, end: negative + value });
      negative += value;
    }
  });
  return { segments, positive, negative, total: positive + negative };
}

/** Sort rows by the first series' value, or by the stack total. */
export function sortRows(rows: Row[], series: string[], sort: BarsOptions["sort"], stacked = false): Row[] {
  if (sort === "none") return rows;
  const key = (r: Row) => (stacked ? stackRow(r, series).total : (numberOf(r, series[0]) ?? -Infinity));
  const dir = sort === "descending" ? -1 : 1;
  return [...rows].sort((a, b) => dir * (key(a) - key(b)));
}

/** A horizontal bar from x0 to x1 (square corners). */
export function barPath(x0: number, x1: number, y: number, h: number, _positive: boolean): string {
  const w = Math.max(x1 - x0, 0);
  if (w === 0 || h <= 0) return "";
  return `M${x0},${y}H${x1}V${y + h}H${x0}Z`;
}

/** A vertical column between y0 and y1 (square corners). */
export function columnPath(x: number, w: number, y0: number, y1: number, _positive: boolean): string {
  const top = Math.min(y0, y1);
  const h = Math.abs(y1 - y0);
  if (h === 0 || w <= 0) return "";
  return `M${x},${top}H${x + w}V${top + h}H${x}Z`;
}
