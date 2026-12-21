import { csvParseRows, tsvParseRows } from "d3";
import type { Cell, Row } from "./types";

/**
 * Turn a raw text cell into a number, boolean, null or trimmed string.
 *
 * Numbers may use thousands separators, a leading $ or a trailing %.
 * Values with leading zeros (ZIP codes, FIPS codes like "029") stay text so
 * they still join to boundary files.
 */
export function convertCell(raw: string): Cell {
  const value = raw.trim();
  if (value === "") return null;

  const lower = value.toLowerCase();
  if (lower === "true") return true;
  if (lower === "false") return false;

  const numeric = value.replace(/^\$/, "").replace(/%$/, "").replace(/,/g, "");
  const looksNumeric = /^-?(\d+\.?\d*|\.\d+)$/.test(numeric);
  const hasLeadingZero = /^-?0\d/.test(numeric);
  if (looksNumeric && !hasLeadingZero) return Number(numeric);

  return value;
}

export interface ParsedTable {
  columns: string[];
  rows: Row[];
}

/**
 * Parse pasted or uploaded text. Tabs are detected automatically, so data
 * copied straight out of a spreadsheet works as well as CSV.
 */
export function parseTable(text: string): ParsedTable {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) return { columns: [], rows: [] };

  const firstLine = trimmed.split(/\r?\n/, 1)[0];
  const parseRows = firstLine.includes("\t") ? tsvParseRows : csvParseRows;
  const grid = parseRows(trimmed).filter((cells) => cells.some((c) => c.trim() !== ""));
  const [header = [], ...body] = grid;

  const columns = uniqueNames(header.map((h, i) => h.trim() || `Column ${i + 1}`));
  const rows = body.map((cells) => {
    const row: Row = {};
    columns.forEach((name, i) => {
      row[name] = convertCell(cells[i] ?? "");
    });
    return row;
  });
  return { columns, rows };
}

/** Make repeated header names distinct: "Year", "Year (2)". */
function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name} (${count})`;
  });
}

/** Columns where every non-empty value is a number. */
export function numericColumns(columns: string[], rows: Row[]): string[] {
  return columns.filter((col) => {
    const filled = rows.map((r) => r[col]).filter((v) => v !== null);
    return filled.length > 0 && filled.every((v) => typeof v === "number");
  });
}

/** Columns that hold at least one text value. */
export function textColumns(columns: string[], rows: Row[]): string[] {
  return columns.filter((col) => rows.some((r) => typeof r[col] === "string"));
}

/** Write rows back out as CSV for the reader-facing data download. */
export function toCSV(columns: string[], rows: Row[]): string {
  const escape = (v: Cell) => {
    const s = v === null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map(escape).join(","), ...rows.map((r) => columns.map((c) => escape(r[c])).join(","))].join("\n");
}
