import { describe, expect, it } from "vitest";
import { createSpec, parseTable, render, upgradeSpec, withData } from "../src/engine";
import { barPath, sortRows } from "../src/engine/charts/bar";
import { columnPath, stackRow } from "../src/engine/charts/shared";
import { inspectX, parseDate } from "../src/engine/xvalues";

function sample() {
  const { columns, rows } = parseTable("City,Pop\nA,10\nB,30\nC,-5\nD,20");
  return withData(createSpec({ slug: "test", text: { headline: "Head", source: "Census", altText: "Alt" } }), columns, rows);
}

describe("withData", () => {
  it("picks a text label column and a numeric value column", () => {
    const spec = sample();
    expect(spec.categoryColumn).toBe("City");
    expect(spec.valueColumns).toEqual(["Pop"]);
  });
});

describe("render", () => {
  it("draws one bar per numeric row with the frame around it", () => {
    const el = document.createElement("div");
    render(el, sample(), { width: 600 });
    expect(el.querySelectorAll(".dv-bar")).toHaveLength(4);
    expect(el.querySelector(".dv-headline")?.textContent).toBe("Head");
    expect(el.querySelector(".dv-source")?.textContent).toBe("Source: Census");
    expect(el.querySelector(".dv-data-link")).not.toBeNull();
    expect(el.querySelector(".dv-chart")?.getAttribute("aria-label")).toBe("Alt");
  });

  it("keeps labels left of the bars on narrow screens", () => {
    const el = document.createElement("div");
    render(el, sample(), { width: 320 });
    expect(el.querySelector(".dv-bar text")?.getAttribute("text-anchor")).toBe("end");
  });

  it("mutes bars that aren't highlighted", () => {
    const el = document.createElement("div");
    const spec = sample();
    render(el, { ...spec, bars: { ...spec.bars, highlight: [{ label: "B", color: 0 }] } }, { width: 600 });
    const fills = [...el.querySelectorAll(".dv-bar path")].map((p) => p.getAttribute("fill"));
    expect(new Set(fills).size).toBe(2);
  });

  it("draws each highlighted bar in its own color", () => {
    const el = document.createElement("div");
    const spec = sample();
    const highlight = [{ label: "A", color: 0 }, { label: "B", color: 2 }];
    render(el, { ...spec, bars: { ...spec.bars, highlight } }, { width: 600 });
    const fills = [...el.querySelectorAll(".dv-bar path")].map((p) => p.getAttribute("fill"));
    expect(new Set(fills).size).toBe(3);
    expect(fills[0]).not.toBe(fills[1]);
  });

  it("upgrades 0.1 highlight lists", () => {
    const old = { ...sample(), bars: { ...sample().bars, highlight: ["B"] as unknown as never[] } };
    expect(upgradeSpec(old).bars.highlight).toEqual([{ label: "B", color: 0 }]);
  });

  it("escapes markup in labels and text", () => {
    const el = document.createElement("div");
    const { columns, rows } = parseTable('name,v\n"<img src=x onerror=alert(1)>",1');
    render(el, withData(createSpec({ text: { headline: "<b>hi</b>" } }), columns, rows), { width: 600 });
    expect(el.querySelector("img")).toBeNull();
    expect(el.querySelector("b")).toBeNull();
  });

  it("omits the data link when downloads are off", () => {
    const el = document.createElement("div");
    render(el, { ...sample(), dataDownload: false }, { width: 600 });
    expect(el.querySelector(".dv-data-link")).toBeNull();
  });
});

describe("bar helpers", () => {
  it("sorts by value", () => {
    const spec = sample();
    expect(sortRows(spec.data, ["Pop"], "descending").map((r) => r.City)).toEqual(["B", "D", "A", "C"]);
  });
  it("draws square bars", () => {
    expect(barPath(0, 100, 0, 20, true)).toBe("M0,0H100V20H0Z");
    expect(barPath(10, 10, 0, 20, true)).toBe("");
  });
});

describe("frame", () => {
  it("labels the credit line Credit:", () => {
    const el = document.createElement("div");
    const { columns, rows } = parseTable("a,b\nx,1");
    render(el, withData(createSpec({ text: { credit: "Jane Doe" } }), columns, rows), { width: 600 });
    expect(el.querySelector(".dv-credit")?.textContent).toBe("Credit: Jane Doe");
  });
});

describe("source link", () => {
  const draw = (sourceUrl: string) => {
    const el = document.createElement("div");
    const { columns, rows } = parseTable("a,b\nx,1");
    render(el, withData(createSpec({ text: { source: "Census", sourceUrl } }), columns, rows), { width: 600 });
    return el;
  };
  it("links the source name", () => {
    const a = draw("https://data.census.gov").querySelector<HTMLAnchorElement>(".dv-source-link");
    expect(a?.href).toBe("https://data.census.gov/");
    expect(a?.textContent).toBe("Census");
    expect(a?.rel).toContain("noopener");
  });
  it("adds https to a bare domain", () => {
    expect(draw("census.gov").querySelector<HTMLAnchorElement>(".dv-source-link")?.href).toBe("https://census.gov/");
  });
  it("refuses script links", () => {
    const el = draw("javascript:alert(1)");
    expect(el.querySelector(".dv-source-link")).toBeNull();
    expect(el.querySelector(".dv-source")?.textContent).toBe("Source: Census");
  });
});

describe("per-bar values", () => {
  it("hides the value only on listed bars", () => {
    const el = document.createElement("div");
    const spec = sample();
    render(el, { ...spec, bars: { ...spec.bars, hideValues: ["A", "C"] } }, { width: 600 });
    const values = [...el.querySelectorAll(".dv-value")].map((t) => t.textContent);
    expect(values).toEqual(["30", "20"]);
  });
  it("upgrades 0.2 files with no hideValues", () => {
    const spec = sample();
    const { hideValues: _drop, ...bars } = spec.bars;
    expect(upgradeSpec({ ...spec, bars: bars as typeof spec.bars }).bars.hideValues).toEqual([]);
  });
});

describe("description", () => {
  it("renames 0.2 chatter to description", () => {
    const spec = { ...sample(), text: { chatter: "Old intro", kicker: "Old label" } as never };
    expect(upgradeSpec(spec).text).toEqual({ description: "Old intro", topline: "Old label" });
  });
});

describe("tooltips", () => {
  it("can be turned off", () => {
    const on = document.createElement("div");
    const off = document.createElement("div");
    render(on, sample(), { width: 600 });
    render(off, { ...sample(), tooltips: false }, { width: 600 });
    expect(on.querySelector(".dv-tooltip")).not.toBeNull();
    expect(off.querySelector(".dv-tooltip")).toBeNull();
    expect(off.querySelector(".dv-bar")?.getAttribute("tabindex")).toBeNull();
  });
});

describe("upgrade 0.3 to 0.4", () => {
  it("moves bar settings to bars and the label/value columns up", () => {
    const { bars: _b, categoryColumn: _c, valueColumns: _v, ...rest } = sample();
    const old = { ...rest, engineVersion: "0.3.0", bar: { labelColumn: "City", valueColumn: "Pop", sort: "descending", highlight: [], hideValues: ["A"] } } as never;
    const up = upgradeSpec(old);
    expect(up.categoryColumn).toBe("City");
    expect(up.valueColumns).toEqual(["Pop"]);
    expect(up.bars.sort).toBe("descending");
    expect(up.bars.hideValues).toEqual(["A"]);
    expect("bar" in up).toBe(false);
    expect(up.line.labels).toBe("end");
  });
});

function multi(type: "bar" | "column" | "line", mode: "grouped" | "stacked" = "grouped") {
  const { columns, rows } = parseTable("Year,North,South,East\n2020,10,20,-4\n2021,12,18,6\n2022,15,25,8");
  const spec = withData(createSpec({ type, text: { headline: "Multi" } }), columns, rows);
  return { ...spec, valueColumns: ["North", "South", "East"], bars: { ...spec.bars, mode } };
}

describe("multi-series bars", () => {
  it("draws grouped bars, one per value, with a legend", () => {
    const el = document.createElement("div");
    render(el, multi("bar"), { width: 600 });
    expect(el.querySelectorAll(".dv-bar path")).toHaveLength(9);
    expect(el.querySelectorAll(".dv-legend-item, .dv-legend > *").length).toBeGreaterThanOrEqual(3);
  });
  it("draws stacked bars as one row each", () => {
    const el = document.createElement("div");
    render(el, multi("bar", "stacked"), { width: 600 });
    expect(el.querySelectorAll(".dv-bar")).toHaveLength(3);
  });
});

describe("column chart", () => {
  it("draws one column per row for a single series", () => {
    const el = document.createElement("div");
    const { columns, rows } = parseTable("Year,Pop\n1950,857\n1960,750\n1970,622");
    render(el, withData(createSpec({ type: "column" }), columns, rows), { width: 600 });
    expect(el.querySelectorAll(".dv-columns .dv-mark")).toHaveLength(3);
  });
  it("draws grouped and stacked columns", () => {
    const grouped = document.createElement("div");
    const stacked = document.createElement("div");
    render(grouped, multi("column"), { width: 600 });
    render(stacked, multi("column", "stacked"), { width: 600 });
    expect(grouped.querySelectorAll(".dv-columns .dv-mark")).toHaveLength(9);
    expect(stacked.querySelectorAll(".dv-columns .dv-mark")).toHaveLength(9);
  });
});

describe("column labels", () => {
  it("angles every label when they don't fit flat", () => {
    const el = document.createElement("div");
    const { columns, rows } = parseTable("Area,Pop\nNorth County,1\nSouth County,2\nWest County,3\nCentral Corridor,4\nDowntown West,5\nNorth Riverfront,6\nCarondelet Park,7\nTower Grove South,8");
    render(el, withData(createSpec({ type: "column" }), columns, rows), { width: 360 });
    const labels = [...el.querySelectorAll(".dv-x-labels text")];
    expect(labels).toHaveLength(8);
    expect(labels[0].getAttribute("transform")).toContain("rotate(-40)");
  });
});

describe("line chart", () => {
  const line = (width: number) => {
    const el = document.createElement("div");
    render(el, multi("line"), { width });
    return el;
  };
  it("draws one path per series", () => {
    expect(line(600).querySelectorAll(".dv-lines path")).toHaveLength(3);
  });
  it("labels line ends on wide screens", () => {
    expect(line(860).querySelectorAll(".dv-end-labels text").length).toBeGreaterThanOrEqual(3);
  });
  it("draws annotations", () => {
    const el = document.createElement("div");
    const spec = multi("line");
    render(el, { ...spec, line: { ...spec.line, annotations: [{ x: "2021", series: "South", text: "A note" }] } }, { width: 600 });
    expect(el.querySelector(".dv-annotations")?.textContent).toContain("A note");
  });
  it("can turn tooltips off", () => {
    const el = document.createElement("div");
    render(el, { ...multi("line"), tooltips: false }, { width: 600 });
    expect(el.querySelector(".dv-overlay")).toBeNull();
  });
});

describe("shared helpers", () => {
  it("stacks negatives below zero and positives above", () => {
    const { segments, positive, negative, total } = stackRow({ a: 5, b: -3, c: 2 }, ["a", "b", "c"]);
    expect(positive).toBe(7);
    expect(negative).toBe(-3);
    expect(total).toBe(4);
    expect(segments.find((s) => s.series === "c")).toMatchObject({ start: 5, end: 7 });
    expect(segments.find((s) => s.series === "b")).toMatchObject({ start: 0, end: -3 });
  });
  it("draws square columns", () => {
    expect(columnPath(0, 20, 100, 40, true)).toBe("M0,40H20V100H0Z");
    expect(columnPath(0, 20, 50, 50, true)).toBe("");
  });
});

describe("x values", () => {
  it("reads plain years as numbers", () => {
    expect(inspectX([1950, 1960, 1970])).toMatchObject({ kind: "number", precision: "year" });
  });
  it("reads ISO months and US dates", () => {
    expect(parseDate("2024-03")).toEqual({ time: Date.UTC(2024, 2, 1), precision: "month" });
    expect(parseDate("3/15/2024")).toEqual({ time: Date.UTC(2024, 2, 15), precision: "day" });
    expect(inspectX(["2024-01", "2024-02"]).kind).toBe("date");
  });
  it("falls back to text", () => {
    expect(inspectX(["Q1", "Q2"])).toMatchObject({ kind: "text", values: [0, 1] });
  });
});
