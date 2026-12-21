import {
  ENGINE_VERSION,
  createSpec,
  defaultTheme,
  numericColumns,
  parseTable,
  render,
  toCSV,
  upgradeSpec,
  validateSpec,
  withData,
  type GraphicSpec,
  type GraphicText,
} from "../engine";
import { SAMPLE_CSV, SAMPLE_TEXT } from "./sample";

const STORAGE_KEY = "dv-editor-draft";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = <T extends HTMLElement = HTMLInputElement>(id: string) => $<T>(id);

const preview = $<HTMLDivElement>("preview");
const dataInput = input<HTMLTextAreaElement>("data-input");
const dataStatus = $<HTMLParagraphElement>("data-status");
const labelSelect = input<HTMLSelectElement>("label-column");
const valueSelect = input<HTMLSelectElement>("value-column");
const highlightList = $<HTMLDivElement>("highlight-list");
const valueList = $<HTMLFieldSetElement>("value-list");
const TEXT_FIELDS: (keyof GraphicText)[] = ["topline", "headline", "description", "chartLabel", "notes", "source", "sourceUrl", "credit", "altText"];

let spec: GraphicSpec = loadDraft() ?? starterSpec();
let previewWidth = 600;

$("engine-version").textContent = ENGINE_VERSION;

for (const [key, palette] of Object.entries(defaultTheme.palettes)) {
  input<HTMLSelectElement>("palette").append(new Option(palette.label, key));
}

function starterSpec(): GraphicSpec {
  const { columns, rows } = parseTable(SAMPLE_CSV);
  return withData(
    createSpec({ slug: "mo-largest-cities", text: { ...SAMPLE_TEXT }, bar: { ...createSpec().bar, sort: "descending", highlight: [{ label: "Kansas City", color: 0 }, { label: "St. Louis", color: 1 }] } }),
    columns,
    rows,
  );
}

/** Push the spec's values into the form. */
function fillForm(): void {
  dataInput.value = toCSV(spec.columns, spec.data);
  fillColumnSelects();
  input<HTMLSelectElement>("sort").value = spec.bar.sort;
  input<HTMLSelectElement>("palette").value = spec.palette;
  input("axis-min").value = spec.bar.min === null ? "" : String(spec.bar.min);
  input("axis-max").value = spec.bar.max === null ? "" : String(spec.bar.max);
  input("show-values").checked = spec.bar.showValues;
  input<HTMLSelectElement>("num-style").value = spec.format.style;
  input("num-decimals").value = String(spec.format.decimals);
  input("num-fraction").checked = Boolean(spec.format.percentIsFraction);
  input("num-prefix").value = spec.format.prefix ?? "";
  input("num-suffix").value = spec.format.suffix ?? "";
  for (const field of TEXT_FIELDS) input<HTMLInputElement | HTMLTextAreaElement>(`text-${field}`).value = spec.text[field] ?? "";
  input("slug").value = spec.slug;
  input("data-download").checked = spec.dataDownload;
  input("tooltips").checked = spec.tooltips;
  fillHighlights();
  updateFractionRow();
}

function fillColumnSelects(): void {
  const nums = numericColumns(spec.columns, spec.data);
  labelSelect.replaceChildren(...spec.columns.map((c) => new Option(c, c)));
  valueSelect.replaceChildren(...nums.map((c) => new Option(c, c)));
  labelSelect.value = spec.bar.labelColumn;
  valueSelect.value = spec.bar.valueColumn;
  dataStatus.textContent = spec.data.length
    ? `${spec.data.length} rows · ${spec.columns.length} columns${nums.length ? "" : " · no number columns found"}`
    : "No data yet.";
}

/**
 * One row per bar label with a row of color swatches: "none" plus each
 * palette color. Picking a swatch highlights that bar in that color.
 */
function fillHighlights(): void {
  const labels = [...new Set(spec.data.map((r) => String(r[spec.bar.labelColumn] ?? "")))].filter(Boolean);
  const colors = defaultTheme.palettes[spec.palette]?.colors ?? Object.values(defaultTheme.palettes)[0].colors;
  const current = new Map(spec.bar.highlight.map((h) => [h.label, h.color]));
  const hidden = new Set(spec.bar.hideValues);
  highlightList.replaceChildren(
    ...labels.map((label, row) => {
      const line = document.createElement("div");
      line.className = "hl-row";
      line.dataset.label = label;
      const name = Object.assign(document.createElement("span"), { className: "hl-name", textContent: label });
      const swatches = document.createElement("div");
      swatches.className = "hl-swatches";
      swatches.setAttribute("role", "radiogroup");
      swatches.setAttribute("aria-label", `Color for ${label}`);
      const options = [-1, ...colors.map((_, i) => i)];
      for (const slot of options) {
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = `hl-${row}`;
        radio.value = String(slot);
        radio.className = slot < 0 ? "hl-swatch hl-none" : "hl-swatch";
        radio.checked = (current.get(label) ?? -1) === slot;
        radio.setAttribute("aria-label", slot < 0 ? "No highlight" : `Color ${slot + 1}`);
        if (slot >= 0) radio.style.setProperty("--swatch", colors[slot]);
        swatches.append(radio);
      }
      line.append(name, swatches);
      return line;
    }),
  );

  // Separate checklist: which bars print their value.
  valueList.hidden = !spec.bar.showValues;
  valueList.querySelector(".chip-list")!.replaceChildren(
    ...labels.map((label) => {
      const wrap = document.createElement("label");
      wrap.className = "chip";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = label;
      box.checked = !hidden.has(label);
      wrap.append(box, document.createTextNode(label));
      return wrap;
    }),
  );
}

function readHiddenValues(): string[] {
  return [...valueList.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].filter((b) => !b.checked).map((b) => b.value);
}

function readHighlights(): GraphicSpec["bar"]["highlight"] {
  return [...highlightList.querySelectorAll<HTMLDivElement>(".hl-row")].flatMap((line) => {
    const picked = line.querySelector<HTMLInputElement>("input:checked");
    const color = picked ? Number(picked.value) : -1;
    return color >= 0 ? [{ label: line.dataset.label ?? "", color }] : [];
  });
}

function updateFractionRow(): void {
  $("fraction-row").hidden = spec.format.style !== "percent";
}

/** Read the form back into the spec. */
function readForm(): void {
  const num = (id: string) => (input(id).value.trim() === "" ? null : Number(input(id).value));
  const text: GraphicText = {};
  for (const field of TEXT_FIELDS) {
    const value = input<HTMLInputElement | HTMLTextAreaElement>(`text-${field}`).value.trim();
    if (value) text[field] = value;
  }
  spec = {
    ...spec,
    slug: input("slug").value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
    palette: input<HTMLSelectElement>("palette").value,
    dataDownload: input("data-download").checked,
    tooltips: input("tooltips").checked,
    text,
    format: {
      style: input<HTMLSelectElement>("num-style").value as GraphicSpec["format"]["style"],
      decimals: Math.min(Math.max(Number(input("num-decimals").value) || 0, 0), 4),
      percentIsFraction: input("num-fraction").checked,
      prefix: input("num-prefix").value || undefined,
      suffix: input("num-suffix").value || undefined,
    },
    bar: {
      ...spec.bar,
      labelColumn: labelSelect.value,
      valueColumn: valueSelect.value,
      sort: input<HTMLSelectElement>("sort").value as GraphicSpec["bar"]["sort"],
      showValues: input("show-values").checked,
      min: num("axis-min"),
      max: num("axis-max"),
      highlight: readHighlights(),
      hideValues: readHiddenValues(),
    },
  };
}

function draw(): void {
  preview.style.width = `${previewWidth}px`;
  if (!spec.bar.valueColumn) {
    preview.replaceChildren(Object.assign(document.createElement("p"), { className: "hint", textContent: "Add data with at least one column of numbers to see a chart." }));
    return;
  }
  render(preview, spec, { width: previewWidth });
  saveDraft();
}

function onDataChange(): void {
  const { columns, rows } = parseTable(dataInput.value);
  spec = withData(spec, columns, rows);
  fillColumnSelects();
  fillHighlights();
  draw();
}

// --- Events -----------------------------------------------------------------

let dataTimer: number | undefined;
dataInput.addEventListener("input", () => {
  window.clearTimeout(dataTimer);
  dataTimer = window.setTimeout(onDataChange, 250);
});

$("settings").addEventListener("input", (event) => {
  if (event.target === dataInput) return;
  readForm();
  const id = (event.target as HTMLElement).id;
  if (event.target === labelSelect || id === "palette" || id === "show-values") fillHighlights();
  updateFractionRow();
  draw();
});
$("settings").addEventListener("submit", (event) => event.preventDefault());

input("data-file").addEventListener("change", async (event) => {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  dataInput.value = await file.text();
  onDataChange();
});

document.querySelectorAll<HTMLButtonElement>(".preview-bar button").forEach((button) => {
  button.addEventListener("click", () => {
    previewWidth = Number(button.dataset.width);
    document.querySelectorAll(".preview-bar button").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
    draw();
  });
});

$("save-file").addEventListener("click", () => {
  readForm();
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${spec.slug || "graphic"}.json` });
  link.click();
  URL.revokeObjectURL(link.href);
});

input("open-file").addEventListener("change", async (event) => {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  field.value = "";
  if (!file) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    showMessage("That file isn't valid JSON.");
    return;
  }
  const problems = validateSpec(parsed);
  if (problems.length) {
    showMessage(`Couldn't open this graphic. ${problems.join(" ")}`);
    return;
  }
  showMessage("");
  spec = upgradeSpec({ ...createSpec(), ...(parsed as GraphicSpec) });
  fillForm();
  draw();
});

const newConfirm = $("new-confirm");
$("new-graphic").addEventListener("click", () => {
  newConfirm.hidden = false;
  $("new-graphic").hidden = true;
});
$("new-no").addEventListener("click", () => {
  newConfirm.hidden = true;
  $("new-graphic").hidden = false;
});
$("new-yes").addEventListener("click", () => {
  newConfirm.hidden = true;
  $("new-graphic").hidden = false;
  spec = createSpec();
  fillForm();
  draw();
});

function showMessage(text: string): void {
  const box = $("app-message");
  box.textContent = text;
  box.hidden = !text;
}

// --- Draft autosave ---------------------------------------------------------

function saveDraft(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(spec));
  } catch {
    // Storage full or blocked: the editor still works, it just won't restore.
  }
}

function loadDraft(): GraphicSpec | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateSpec(parsed).length ? null : upgradeSpec({ ...createSpec(), ...parsed });
  } catch {
    return null;
  }
}

fillForm();
draw();
