import { createSpec, defaultTheme, parseTable, render, withData, type GraphicSpec } from "../engine";
import { starterSpec } from "./sample";

function card(parent: HTMLElement, label: string, width: number, spec: GraphicSpec): void {
  const wrap = document.createElement("div");
  const caption = Object.assign(document.createElement("p"), { className: "card-label", textContent: label });
  const box = Object.assign(document.createElement("div"), { className: "card" });
  box.style.width = `${width}px`;
  box.style.boxSizing = "content-box";
  wrap.append(caption, box);
  parent.append(wrap);
  render(box, spec, { width });
}

const bar = starterSpec("bar");
const column = starterSpec("column");
const line = starterSpec("line");
const choropleth = starterSpec("map");
const outline = starterSpec("map-outline");
const dots = starterSpec("map-dots");

const palettes = document.getElementById("palettes")!;
for (const [key, palette] of Object.entries(defaultTheme.palettes)) {
  const block = document.createElement("div");
  block.append(Object.assign(document.createElement("p"), { className: "card-label", textContent: `${palette.label} (${key})` }));
  const swatches = Object.assign(document.createElement("div"), { className: "swatches" });
  for (const color of palette.colors) {
    const cell = document.createElement("div");
    const chip = Object.assign(document.createElement("div"), { className: "swatch" });
    chip.style.background = color;
    cell.append(chip, Object.assign(document.createElement("div"), { className: "swatch-hex", textContent: color }));
    swatches.append(cell);
  }
  block.append(swatches);
  palettes.append(block);
}

function section(id: string, specs: [string, number, GraphicSpec][]): void {
  const parent = document.getElementById(id)!;
  for (const [label, width, spec] of specs) card(parent, label, width, spec);
}

function table(csv: string, settings: Partial<GraphicSpec>, columns?: string[]): GraphicSpec {
  const parsed = parseTable(csv);
  const spec = withData(createSpec(settings), parsed.columns, parsed.rows);
  return columns ? { ...spec, valueColumns: columns } : spec;
}

section("bars", [
  ["Phone · 360", 360, bar],
  ["Tablet · 600 · Ember", 600, { ...bar, palette: "ember" }],
  ["Desktop · 860 · Confluence, no highlight", 860, { ...bar, palette: "confluence", bars: { ...bar.bars, highlight: [] } }],
]);

section("columns", [
  ["Phone · 360", 360, column],
  ["Tablet · 600", 600, column],
  ["Desktop · 860", 860, { ...column, palette: "ember" }],
]);

section("lines", [
  ["Phone · 360 (line key)", 360, line],
  ["Tablet · 600", 600, line],
  ["Desktop · 860 · dots", 860, { ...line, palette: "confluence", line: { ...line.line, dots: true } }],
]);

section("maps", [
  ["Colored areas · 360", 360, choropleth],
  ["Colored areas · 600 · equal counts, Ember", 600, { ...choropleth, palette: "ember", map: { ...choropleth.map, breaks: "quantile" } }],
  ["Colored areas · 860 · 3 steps, Confluence", 860, { ...choropleth, palette: "confluence", map: { ...choropleth.map, steps: 3 } }],
  ["Highlighted areas · 360", 360, outline],
  ["Highlighted areas · 600", 600, outline],
  ["Dots sized by population · 360", 360, dots],
  ["Dots sized by population · 600", 600, dots],
  ["Dots, same size, highlights · 600", 600, { ...dots, map: { ...dots.map, sizeColumn: "", highlight: [{ label: "St. Louis", color: 1 }, { label: "Kansas City", color: 0 }] } }],
  ["Missing data · 600", 600, { ...choropleth, text: { ...choropleth.text, headline: "Areas with no data stay gray (made-up gaps)" }, data: choropleth.data.filter((_, i) => i % 7 !== 0) }],
]);

const survey = "Answer,2022,2024\nStrongly agree,18,24\nAgree,31,29\nNeutral,22,19\nDisagree,17,16\nStrongly disagree,12,12";
const sources = "Year,Sales tax,Property tax,Earnings tax,Other\n2021,210,92,138,40\n2022,232,95,171,44\n2023,241,99,180,-12\n2024,248,104,183,38";
const monthly = "Month,Rent,Wages\n2023-01,100,100\n2023-04,101.2,100.6\n2023-07,102.9,101.1\n2023-10,104.1,101.9\n2024-01,105.0,102.8\n2024-04,106.3,103.2\n2024-07,107.8,104.0\n2024-10,108.4,104.9";
const neg = "Measure,Change\nRents,12.4\nHome prices,6.1\nWages,3.2\nVacancy rate,-1.8\nNew permits,-7.5";
const long = "District,Share\nRiverview Gardens School District,0.81\nNormandy Schools Collaborative,0.74\nSpecial School District of St. Louis County,0.42\nClayton,0.18";
const made = "Made-up numbers for testing";
const areas = "Neighborhood,Residents\nDowntown West,8420\nCentral West End,15900\nTower Grove South,15100\nCarondelet,8900\nBevo Mill,12100\nDutchtown,15400\nSoulard,5900\nThe Hill,2600\nNorth Riverfront,150\nBenton Park West,4100";

section("edges", [
  ["Angled column labels · 360", 360, table(areas, { type: "column", text: { headline: "Crowded labels tilt (made-up example)", source: made } })],
  ["Angled column labels · 600", 600, table(areas, { type: "column", text: { headline: "Crowded labels tilt (made-up example)", source: made } })],
  ["Grouped bars, two series · 600", 600, table(survey, { text: { headline: "Grouped bars (made-up example)", source: made }, format: { style: "percent", decimals: 0 } }, ["2022", "2024"])],
  ["Stacked columns with a negative · 600", 600, (() => { const s = table(sources, { type: "column", text: { headline: "Stacked columns (made-up example)", source: made }, format: { style: "number", decimals: 0, prefix: "$", suffix: "M" } }, ["Sales tax", "Property tax", "Earnings tax", "Other"]); return { ...s, bars: { ...s.bars, mode: "stacked" as const } }; })()],
  ["Stacked bars · 360", 360, (() => { const s = table(sources, { text: { headline: "Stacked bars (made-up example)", source: made } }, ["Sales tax", "Property tax", "Earnings tax", "Other"]); return { ...s, bars: { ...s.bars, mode: "stacked" as const } }; })()],
  ["Monthly dates, AP style · 600", 600, table(monthly, { type: "line", text: { headline: "Line with dates (made-up example)", source: made, chartLabel: "Index, January 2023 = 100" }, format: { style: "number", decimals: 1 } }, ["Rent", "Wages"])],
  ["Negative values, percent · 600", 600, table(neg, { text: { headline: "Change since 2024 (made-up example)", chartLabel: "Percent change" }, format: { style: "percent", decimals: 1 } })],
  ["Long labels, fraction percent · 360", 360, table(long, { text: { headline: "Long labels wrap (made-up example)" }, format: { style: "percent", decimals: 0, percentIsFraction: true } })],
]);
