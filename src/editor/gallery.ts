import { createSpec, defaultTheme, parseTable, render, withData, type GraphicSpec } from "../engine";
import { SAMPLE_CSV, SAMPLE_TEXT } from "./sample";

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

const { columns, rows } = parseTable(SAMPLE_CSV);
const base = withData(
  createSpec({ slug: "mo-largest-cities", text: { ...SAMPLE_TEXT }, bar: { ...createSpec().bar, sort: "descending", highlight: [{ label: "Kansas City", color: 0 }, { label: "St. Louis", color: 1 }] } }),
  columns,
  rows,
);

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

const widths = document.getElementById("widths")!;
card(widths, "Phone · 360", 360, base);
card(widths, "Tablet · 600", 600, { ...base, palette: "ember" });
card(widths, "Desktop · 860", 860, { ...base, palette: "confluence", bar: { ...base.bar, highlight: [] } });

const edges = document.getElementById("edges")!;
const neg = parseTable("Measure,Change\nRents,12.4\nHome prices,6.1\nWages,3.2\nVacancy rate,-1.8\nNew permits,-7.5");
card(
  edges,
  "Negative values, percent format · 600",
  600,
  withData(createSpec({ text: { headline: "Change since 2024 (made-up example)", chartLabel: "Percent change" }, format: { style: "percent", decimals: 1 } }), neg.columns, neg.rows),
);
const long = parseTable(
  "District,Share\nRiverview Gardens School District,0.81\nNormandy Schools Collaborative,0.74\nSpecial School District of St. Louis County,0.42\nClayton,0.18",
);
card(
  edges,
  "Long labels, fraction percent · 360",
  360,
  withData(createSpec({ text: { headline: "Long labels wrap (made-up example)" }, format: { style: "percent", decimals: 0, percentIsFraction: true } }), long.columns, long.rows),
);
