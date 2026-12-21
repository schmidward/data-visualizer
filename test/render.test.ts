import { describe, expect, it } from "vitest";
import { createSpec, parseTable, render, upgradeSpec, withData } from "../src/engine";
import { barPath, sortRows } from "../src/engine/charts/bar";

function sample() {
  const { columns, rows } = parseTable("City,Pop\nA,10\nB,30\nC,-5\nD,20");
  return withData(createSpec({ slug: "test", text: { headline: "Head", source: "Census", altText: "Alt" } }), columns, rows);
}

describe("withData", () => {
  it("picks a text label column and a numeric value column", () => {
    const spec = sample();
    expect(spec.bar.labelColumn).toBe("City");
    expect(spec.bar.valueColumn).toBe("Pop");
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
    render(el, { ...spec, bar: { ...spec.bar, highlight: [{ label: "B", color: 0 }] } }, { width: 600 });
    const fills = [...el.querySelectorAll(".dv-bar path")].map((p) => p.getAttribute("fill"));
    expect(new Set(fills).size).toBe(2);
  });

  it("draws each highlighted bar in its own color", () => {
    const el = document.createElement("div");
    const spec = sample();
    const highlight = [{ label: "A", color: 0 }, { label: "B", color: 2 }];
    render(el, { ...spec, bar: { ...spec.bar, highlight } }, { width: 600 });
    const fills = [...el.querySelectorAll(".dv-bar path")].map((p) => p.getAttribute("fill"));
    expect(new Set(fills).size).toBe(3);
    expect(fills[0]).not.toBe(fills[1]);
  });

  it("upgrades 0.1 highlight lists", () => {
    const old = { ...sample(), bar: { ...sample().bar, highlight: ["B"] as unknown as never[] } };
    expect(upgradeSpec(old).bar.highlight).toEqual([{ label: "B", color: 0 }]);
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
    expect(sortRows(spec.data, "Pop", "descending").map((r) => r.City)).toEqual(["B", "D", "A", "C"]);
  });
  it("rounds only the data end", () => {
    expect(barPath(0, 100, 0, 20, true)).toMatch(/^M0,0H96Q100,0/);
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
    render(el, { ...spec, bar: { ...spec.bar, hideValues: ["A", "C"] } }, { width: 600 });
    const values = [...el.querySelectorAll(".dv-value")].map((t) => t.textContent);
    expect(values).toEqual(["30", "20"]);
  });
  it("upgrades 0.2 files with no hideValues", () => {
    const spec = sample();
    const { hideValues: _drop, ...bar } = spec.bar;
    expect(upgradeSpec({ ...spec, bar: bar as typeof spec.bar }).bar.hideValues).toEqual([]);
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
