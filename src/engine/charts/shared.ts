import { numberOf } from "../components/series";
import type { BarsOptions, Row } from "../types";

const CORNER = 4;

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

/** A horizontal bar with rounded corners only on its data end, square at the baseline. */
export function barPath(x0: number, x1: number, y: number, h: number, positive: boolean): string {
  const w = Math.max(x1 - x0, 0);
  const r = Math.min(CORNER, w, h / 2);
  if (w === 0) return "";
  if (positive) {
    return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
  }
  return `M${x1},${y}H${x0 + r}Q${x0},${y} ${x0},${y + r}V${y + h - r}Q${x0},${y + h} ${x0 + r},${y + h}H${x1}Z`;
}

/** A vertical column with rounded corners only on its data end (top for positive values). */
export function columnPath(x: number, w: number, y0: number, y1: number, positive: boolean): string {
  const top = Math.min(y0, y1);
  const h = Math.abs(y1 - y0);
  const r = Math.min(CORNER, h, w / 2);
  if (h === 0 || w <= 0) return "";
  if (positive) {
    return `M${x},${top + h}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${top + h}Z`;
  }
  const bottom = top + h;
  return `M${x},${top}V${bottom - r}Q${x},${bottom} ${x + r},${bottom}H${x + w - r}Q${x + w},${bottom} ${x + w},${bottom - r}V${top}Z`;
}
