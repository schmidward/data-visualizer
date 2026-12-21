import { describe, expect, it } from "vitest";
import { convertCell, numericColumns, parseTable, toCSV } from "../src/engine/data";

describe("convertCell", () => {
  it("converts numbers with commas, dollar signs and percents", () => {
    expect(convertCell("1,234")).toBe(1234);
    expect(convertCell("$12.50")).toBe(12.5);
    expect(convertCell("45%")).toBe(45);
    expect(convertCell("-0.5")).toBe(-0.5);
    expect(convertCell("0")).toBe(0);
  });
  it("keeps codes with leading zeros as text", () => {
    expect(convertCell("029")).toBe("029");
    expect(convertCell("02134")).toBe("02134");
  });
  it("handles booleans, blanks and text", () => {
    expect(convertCell("TRUE")).toBe(true);
    expect(convertCell("false")).toBe(false);
    expect(convertCell("  ")).toBeNull();
    expect(convertCell(" St. Louis ")).toBe("St. Louis");
  });
});

describe("parseTable", () => {
  it("parses CSV with quoted fields", () => {
    const t = parseTable('name,value\n"Smith, Jane",3\nLee,4\n');
    expect(t.columns).toEqual(["name", "value"]);
    expect(t.rows).toEqual([{ name: "Smith, Jane", value: 3 }, { name: "Lee", value: 4 }]);
  });
  it("detects tab-separated data pasted from a spreadsheet", () => {
    const t = parseTable("City\tPop\nA\t1,000\nB\t2,000");
    expect(t.rows[1]).toEqual({ City: "B", Pop: 2000 });
  });
  it("names blank and duplicate headers", () => {
    expect(parseTable("x,,x\n1,2,3").columns).toEqual(["x", "Column 2", "x (2)"]);
  });
  it("skips empty lines and returns nothing for empty input", () => {
    expect(parseTable("a\n1\n\n2\n").rows).toHaveLength(2);
    expect(parseTable("   ")).toEqual({ columns: [], rows: [] });
  });
});

describe("helpers", () => {
  it("finds numeric columns", () => {
    const t = parseTable("a,b,c\nx,1,\ny,2,z");
    expect(numericColumns(t.columns, t.rows)).toEqual(["b"]);
  });
  it("round-trips through CSV", () => {
    const t = parseTable('name,value\n"Smith, Jane",3');
    expect(toCSV(t.columns, t.rows)).toBe('name,value\n"Smith, Jane",3');
  });
});
