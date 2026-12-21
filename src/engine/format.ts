import type { NumberFormat } from "./types";

/**
 * Format a number for display, following AP style: commas for thousands,
 * a % sign with no space, a minus sign for negatives.
 */
export function formatNumber(value: number, fmt: NumberFormat): string {
  let n = value;
  if (fmt.style === "percent" && fmt.percentIsFraction) n = n * 100;

  const body = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: fmt.decimals,
    maximumFractionDigits: fmt.decimals,
  }).format(Math.abs(n));

  const sign = n < 0 && Number(body.replace(/,/g, "")) !== 0 ? "\u2212" : "";
  let out = body;
  if (fmt.style === "currency") out = `$${out}`;
  if (fmt.style === "percent") out = `${out}%`;
  return `${sign}${fmt.prefix ?? ""}${out}${fmt.suffix ?? ""}`;
}

/** Axis ticks drop decimals that are all zeros, so 10.0 shows as 10. */
export function formatTick(value: number, fmt: NumberFormat, step: number): string {
  const scaled = fmt.style === "percent" && fmt.percentIsFraction ? step * 100 : step;
  const decimals = Math.min(fmt.decimals, decimalsNeeded(scaled));
  return formatNumber(value, { ...fmt, decimals });
}

function decimalsNeeded(step: number): number {
  if (!Number.isFinite(step) || step === 0) return 0;
  const text = Math.abs(step).toPrecision(6).replace(/0+$/, "").replace(/\.$/, "");
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

/** AP style abbreviates these months when used with a date; March through July are spelled out. */
const AP_MONTHS = ["Jan.", "Feb.", "March", "April", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];

/** "Sept. 4, 2026" for a full date; "Sept. 2026" when day is omitted. */
export function formatAPDate(date: Date, withDay = true): string {
  const month = AP_MONTHS[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return withDay ? `${month} ${date.getUTCDate()}, ${year}` : `${month} ${year}`;
}

/** Straight quotes and apostrophes become typographic ones; "--" becomes an em dash. */
export function smartQuotes(text: string): string {
  return text
    .replace(/(^|[\s(\[{\u2014-])"/g, "$1\u201C")
    .replace(/"/g, "\u201D")
    .replace(/(^|[\s(\[{\u2014-])'/g, "$1\u2018")
    .replace(/'/g, "\u2019")
    .replace(/--/g, "\u2014");
}
