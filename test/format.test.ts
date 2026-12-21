import { describe, expect, it } from "vitest";
import { formatAPDate, formatNumber, formatTick, smartQuotes } from "../src/engine/format";

describe("formatNumber", () => {
  it("formats plain numbers with commas", () => {
    expect(formatNumber(508090, { style: "number", decimals: 0 })).toBe("508,090");
    expect(formatNumber(-1234.5, { style: "number", decimals: 1 })).toBe("\u22121,234.5");
  });
  it("formats percents stored either way", () => {
    expect(formatNumber(45, { style: "percent", decimals: 0 })).toBe("45%");
    expect(formatNumber(0.456, { style: "percent", decimals: 1, percentIsFraction: true })).toBe("45.6%");
  });
  it("formats dollars and affixes", () => {
    expect(formatNumber(1500, { style: "currency", decimals: 0 })).toBe("$1,500");
    expect(formatNumber(3, { style: "number", decimals: 0, suffix: " pts" })).toBe("3 pts");
  });
  it("never shows a negative zero", () => {
    expect(formatNumber(-0.001, { style: "number", decimals: 0 })).toBe("0");
  });
});

describe("formatTick", () => {
  it("drops decimals the step doesn't need", () => {
    expect(formatTick(100000, { style: "number", decimals: 2 }, 100000)).toBe("100,000");
    expect(formatTick(2.5, { style: "number", decimals: 2 }, 0.5)).toBe("2.5");
  });
});

describe("formatAPDate", () => {
  it("abbreviates only the long months", () => {
    expect(formatAPDate(new Date(Date.UTC(2026, 8, 4)))).toBe("Sept. 4, 2026");
    expect(formatAPDate(new Date(Date.UTC(2026, 2, 1)), false)).toBe("March 2026");
  });
});

describe("smartQuotes", () => {
  it("curls quotes and apostrophes", () => {
    expect(smartQuotes(`Lee's "Summit"`)).toBe("Lee\u2019s \u201CSummit\u201D");
  });
});
