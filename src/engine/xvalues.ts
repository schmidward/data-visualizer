import { formatAPDate } from "./format";
import type { Cell } from "./types";

export type XKind = "date" | "number" | "text";

export interface XInfo {
  kind: XKind;
  /** Position value for each row: a time in ms, a number, or the row index for text. */
  values: number[];
  /** For dates: whether values carry a day ("full"), a month, or only a year. */
  precision: "day" | "month" | "year";
}

const ISO = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/;
const US = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;

/** Parse "2024-03-15", "2024-03" or "3/15/2024" as a UTC date. Plain years stay numbers. */
export function parseDate(value: Cell): { time: number; precision: "day" | "month" } | null {
  if (typeof value !== "string") return null;
  const s = value.trim();
  let m = ISO.exec(s);
  if (m) {
    const [, y, mo, d] = m;
    const time = Date.UTC(Number(y), Number(mo) - 1, d ? Number(d) : 1);
    return Number.isNaN(time) ? null : { time, precision: d ? "day" : "month" };
  }
  m = US.exec(s);
  if (m) {
    const [, mo, d, y] = m;
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    return { time: Date.UTC(year, Number(mo) - 1, Number(d)), precision: "day" };
  }
  return null;
}

/** Work out what kind of x values a column holds. */
export function inspectX(cells: Cell[]): XInfo {
  const filled = cells.filter((c) => c !== null && c !== "");
  if (filled.length && filled.every((c) => typeof c === "number")) {
    const isYear = filled.every((c) => Number.isInteger(c) && (c as number) >= 1000 && (c as number) <= 2999);
    return { kind: "number", values: cells.map((c) => (typeof c === "number" ? c : NaN)), precision: isYear ? "year" : "day" };
  }
  const dates = cells.map(parseDate);
  if (filled.length && dates.every((d, i) => d !== null || cells[i] === null || cells[i] === "")) {
    const precision = dates.some((d) => d?.precision === "day") ? "day" : "month";
    return { kind: "date", values: dates.map((d) => (d ? d.time : NaN)), precision };
  }
  return { kind: "text", values: cells.map((_, i) => i), precision: "day" };
}

/** Label for an x value, AP style for dates; years print without a comma. */
export function formatX(value: number, info: XInfo, raw?: Cell): string {
  if (info.kind === "date") {
    const date = new Date(value);
    return info.precision === "month" ? formatAPDate(date, false) : formatAPDate(date);
  }
  if (info.kind === "number") return info.precision === "year" ? String(value) : value.toLocaleString("en-US");
  return raw === null || raw === undefined ? "" : String(raw);
}

/** Short tick label: "2024" or "Jan. 2024" (first tick and January show the year). */
export function formatXTick(value: number, info: XInfo, first: boolean): string {
  if (info.kind !== "date") return formatX(value, info);
  const date = new Date(value);
  const month = date.getUTCMonth();
  const label = formatAPDate(date, false);
  if (month === 0 && date.getUTCDate() === 1) return String(date.getUTCFullYear());
  return first ? label : label.replace(/ \d{4}$/, "");
}
