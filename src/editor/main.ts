import {
  ENGINE_VERSION,
  createSpec,
  defaultTheme,
  numericColumns,
  paletteColors,
  parseTable,
  render,
  toCSV,
  upgradeSpec,
  validateSpec,
  withData,
  type ChartType,
  type GraphicSpec,
  type GraphicText,
} from "../engine";
import { starterSpec } from "./sample";

const STORAGE_KEY = "dv-editor-draft";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

const preview = $<HTMLDivElement>("preview");
const dataInput = $<HTMLTextAreaElement>("data-input");
const dataStatus = $<HTMLParagraphElement>("data-status");
const categorySelect = $<HTMLSelectElement>("category-column");
const seriesList = $<HTMLDivElement>("series-list");
const highlightList = $<HTMLDivElement>("highlight-list");
const valueList = $<HTMLFieldSetElement>("value-list");
const annotationList = $<HTMLDivElement>("annotation-list");
const TEXT_FIELDS: (keyof GraphicText)[] = ["topline", "headline", "description", "chartLabel", "notes", "source", "sourceUrl", "credit", "altText"];

let spec: GraphicSpec = loadDraft() ?? starterSpec("bar");
let previewWidth = 600;

$("engine-version").textContent = ENGINE_VERSION;
for (const [key, palette] of Object.entries(defaultTheme.palettes)) {
  $<HTMLSelectElement>("palette").append(new Option(palette.label, key));
}

const isBars = () => spec.type === "bar" || spec.type === "column";
const categories = () => [...new Set(spec.data.map((r) => String(r[spec.categoryColumn] ?? "")))].filter(Boolean);
const colors = () => paletteColors(defaultTheme, spec.palette);

// --- Spec → form ------------------------------------------------------------

function fillForm(): void {
  dataInput.value = toCSV(spec.columns, spec.data);
  document.querySelectorAll<HTMLInputElement>('input[name="chart-type"]').forEach((r) => (r.checked = r.value === spec.type));
  $<HTMLSelectElement>("bars-mode").value = spec.bars.mode;
  $<HTMLSelectElement>("sort").value = spec.bars.sort;
  $<HTMLSelectElement>("palette").value = spec.palette;
  const range = spec.type === "line" ? spec.line : spec.bars;
  $("axis-min").value = range.min === null ? "" : String(range.min);
  $("axis-max").value = range.max === null ? "" : String(range.max);
  $("tooltips").checked = spec.tooltips;
  $("show-values").checked = spec.bars.showValues;
  $<HTMLSelectElement>("line-labels").value = spec.line.labels;
  $("line-dots").checked = spec.line.dots;
  $<HTMLSelectElement>("num-style").value = spec.format.style;
  $("num-decimals").value = String(spec.format.decimals);
  $("num-fraction").checked = Boolean(spec.format.percentIsFraction);
  $("num-prefix").value = spec.format.prefix ?? "";
  $("num-suffix").value = spec.format.suffix ?? "";
  for (const field of TEXT_FIELDS) $<HTMLInputElement | HTMLTextAreaElement>(`text-${field}`).value = spec.text[field] ?? "";
  $("slug").value = spec.slug;
  $("data-download").checked = spec.dataDownload;
  fillColumns();
  fillPerCategory();
  fillAnnotations();
  updateVisibility();
}

function fillColumns(): void {
  const nums = numericColumns(spec.columns, spec.data);
  categorySelect.replaceChildren(...spec.columns.map((c) => new Option(c, c)));
  categorySelect.value = spec.categoryColumn;
  const palette = colors();
  const options = nums.filter((c) => c !== spec.categoryColumn);
  seriesList.replaceChildren(
    ...options.map((c) => {
      const wrap = Object.assign(document.createElement("label"), { className: "chip" });
      const box = Object.assign(document.createElement("input"), { type: "checkbox", value: c, checked: spec.valueColumns.includes(c) });
      const index = spec.valueColumns.indexOf(c);
      const swatch = Object.assign(document.createElement("span"), { className: "chip-swatch" });
      swatch.style.background = index >= 0 ? palette[index % palette.length] : "transparent";
      wrap.append(box, swatch, document.createTextNode(c));
      return wrap;
    }),
  );
  dataStatus.textContent = spec.data.length
    ? `${spec.data.length} rows · ${spec.columns.length} columns${nums.length ? "" : " · no number columns found"}`
    : "No data yet.";
}

/** Per-category controls for bar and column charts: value checklist and highlight colors. */
function fillPerCategory(): void {
  const labels = categories();
  const palette = colors();
  const current = new Map(spec.bars.highlight.map((h) => [h.label, h.color]));
  const hidden = new Set(spec.bars.hideValues);

  valueList.querySelector(".chip-list")!.replaceChildren(
    ...labels.map((label) => {
      const wrap = Object.assign(document.createElement("label"), { className: "chip" });
      wrap.append(Object.assign(document.createElement("input"), { type: "checkbox", value: label, checked: !hidden.has(label) }), document.createTextNode(label));
      return wrap;
    }),
  );

  highlightList.replaceChildren(
    ...labels.map((label, row) => {
      const line = Object.assign(document.createElement("div"), { className: "hl-row" });
      line.dataset.label = label;
      const swatches = Object.assign(document.createElement("div"), { className: "hl-swatches" });
      swatches.setAttribute("role", "radiogroup");
      swatches.setAttribute("aria-label", `Color for ${label}`);
      for (const slot of [-1, ...palette.map((_, i) => i)]) {
        const radio = Object.assign(document.createElement("input"), {
          type: "radio",
          name: `hl-${row}`,
          value: String(slot),
          className: slot < 0 ? "hl-swatch hl-none" : "hl-swatch",
          checked: (current.get(label) ?? -1) === slot,
        });
        radio.setAttribute("aria-label", slot < 0 ? "No highlight" : `Color ${slot + 1}`);
        if (slot >= 0) radio.style.setProperty("--swatch", palette[slot]);
        swatches.append(radio);
      }
      line.append(Object.assign(document.createElement("span"), { className: "hl-name", textContent: label }), swatches);
      return line;
    }),
  );
}

function fillAnnotations(): void {
  const labels = categories();
  annotationList.replaceChildren(
    ...spec.line.annotations.map((note, i) => {
      const box = Object.assign(document.createElement("div"), { className: "note" });
      box.dataset.index = String(i);
      const at = document.createElement("select");
      at.className = "note-x";
      at.setAttribute("aria-label", "Point");
      at.append(...labels.map((l) => new Option(l, l)));
      at.value = note.x;
      const line = document.createElement("select");
      line.className = "note-series";
      line.setAttribute("aria-label", "Line");
      line.append(...spec.valueColumns.map((c) => new Option(c, c)));
      line.value = note.series;
      line.hidden = spec.valueColumns.length < 2;
      const remove = Object.assign(document.createElement("button"), { type: "button", textContent: "Remove", className: "note-remove" });
      const text = Object.assign(document.createElement("textarea"), { className: "note-text", rows: 2, value: note.text, placeholder: "What happened here?" });
      text.setAttribute("aria-label", "Note text");
      box.append(at, line, remove, text);
      return box;
    }),
  );
}

/** Show only the controls that apply to the current chart type and series count. */
function updateVisibility(): void {
  const multi = spec.valueColumns.length > 1;
  document.querySelectorAll<HTMLElement>("[data-show]").forEach((el) => {
    const needs = el.dataset.show!.split(" ");
    const ok = needs.every((n) => (n === "bars" ? isBars() : n === "line" ? spec.type === "line" : n === "multi" ? multi : n === "single" ? !multi : true));
    el.hidden = !ok;
  });
  valueList.hidden = !isBars() || !spec.bars.showValues;
  $("fraction-row").hidden = spec.format.style !== "percent";
  $("category-label").textContent = spec.type === "line" ? "X axis (dates, years or labels)" : spec.type === "column" ? "Categories" : "Labels";
}

// --- Form → spec ------------------------------------------------------------

function readForm(): void {
  const num = (id: string) => ($(id).value.trim() === "" ? null : Number($(id).value));
  const text: GraphicText = {};
  for (const field of TEXT_FIELDS) {
    const value = $<HTMLInputElement | HTMLTextAreaElement>(`text-${field}`).value.trim();
    if (value) text[field] = value;
  }
  const type = (document.querySelector<HTMLInputElement>('input[name="chart-type"]:checked')?.value ?? "bar") as ChartType;
  // Keep picked series in the order they were first chosen, so colors don't jump.
  const checked = [...seriesList.querySelectorAll<HTMLInputElement>("input:checked")].map((b) => b.value);
  const valueColumns = [...spec.valueColumns.filter((c) => checked.includes(c)), ...checked.filter((c) => !spec.valueColumns.includes(c))];
  const range = { min: num("axis-min"), max: num("axis-max") };
  const typeChanged = type !== spec.type;

  spec = {
    ...spec,
    type,
    slug: $("slug").value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
    palette: $<HTMLSelectElement>("palette").value,
    dataDownload: $("data-download").checked,
    tooltips: $("tooltips").checked,
    text,
    categoryColumn: categorySelect.value,
    valueColumns,
    format: {
      style: $<HTMLSelectElement>("num-style").value as GraphicSpec["format"]["style"],
      decimals: Math.min(Math.max(Number($("num-decimals").value) || 0, 0), 4),
      percentIsFraction: $("num-fraction").checked,
      prefix: $("num-prefix").value || undefined,
      suffix: $("num-suffix").value || undefined,
    },
    bars: {
      ...spec.bars,
      ...(typeChanged || type === "line" ? {} : range),
      mode: $<HTMLSelectElement>("bars-mode").value as GraphicSpec["bars"]["mode"],
      sort: $<HTMLSelectElement>("sort").value as GraphicSpec["bars"]["sort"],
      showValues: $("show-values").checked,
      highlight: [...highlightList.querySelectorAll<HTMLDivElement>(".hl-row")].flatMap((line) => {
        const color = Number(line.querySelector<HTMLInputElement>("input:checked")?.value ?? -1);
        return color >= 0 ? [{ label: line.dataset.label ?? "", color }] : [];
      }),
      hideValues: [...valueList.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].filter((b) => !b.checked).map((b) => b.value),
    },
    line: {
      ...spec.line,
      ...(typeChanged || type !== "line" ? {} : range),
      labels: $<HTMLSelectElement>("line-labels").value as GraphicSpec["line"]["labels"],
      dots: $("line-dots").checked,
      annotations: [...annotationList.querySelectorAll<HTMLDivElement>(".note")].map((box) => ({
        x: box.querySelector<HTMLSelectElement>(".note-x")!.value,
        series: box.querySelector<HTMLSelectElement>(".note-series")!.value || spec.valueColumns[0],
        text: box.querySelector<HTMLTextAreaElement>(".note-text")!.value,
      })),
    },
  };
}

// --- Drawing ----------------------------------------------------------------

function draw(): void {
  preview.style.width = `${previewWidth}px`;
  if (!spec.valueColumns.length) {
    preview.replaceChildren(Object.assign(document.createElement("p"), { className: "hint", textContent: "Add data with at least one column of numbers to see a chart." }));
    return;
  }
  render(preview, spec, { width: previewWidth });
  saveDraft();
}

function onDataChange(): void {
  const { columns, rows } = parseTable(dataInput.value);
  spec = withData(spec, columns, rows);
  fillColumns();
  fillPerCategory();
  fillAnnotations();
  updateVisibility();
  draw();
}

// --- Events -----------------------------------------------------------------

let dataTimer: number | undefined;
dataInput.addEventListener("input", () => {
  window.clearTimeout(dataTimer);
  dataTimer = window.setTimeout(onDataChange, 250);
});

$("settings").addEventListener("input", (event) => {
  const target = event.target as HTMLElement;
  if (target === dataInput) return;
  const previousType = spec.type;
  readForm();
  if (spec.type !== previousType) {
    // The axis range fields show the new chart type's own range.
    const range = spec.type === "line" ? spec.line : spec.bars;
    $("axis-min").value = range.min === null ? "" : String(range.min);
    $("axis-max").value = range.max === null ? "" : String(range.max);
  }
  if (target === categorySelect) spec = withData(spec, spec.columns, spec.data);
  if (target === categorySelect || target.id === "palette" || seriesList.contains(target)) {
    fillColumns();
    fillPerCategory();
    fillAnnotations();
  }
  updateVisibility();
  draw();
});
$("settings").addEventListener("submit", (event) => event.preventDefault());

$("add-annotation").addEventListener("click", () => {
  const labels = categories();
  if (!labels.length || !spec.valueColumns.length) return;
  spec = {
    ...spec,
    line: { ...spec.line, annotations: [...spec.line.annotations, { x: labels[labels.length - 1], series: spec.valueColumns[0], text: "" }] },
  };
  fillAnnotations();
  annotationList.querySelector<HTMLTextAreaElement>(".note:last-child .note-text")?.focus();
  draw();
});
annotationList.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest(".note-remove");
  if (!button) return;
  const index = Number(button.closest<HTMLElement>(".note")!.dataset.index);
  spec = { ...spec, line: { ...spec.line, annotations: spec.line.annotations.filter((_, i) => i !== index) } };
  fillAnnotations();
  draw();
});

$("data-file").addEventListener("change", async (event) => {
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

$("open-file").addEventListener("change", async (event) => {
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
  spec = upgradeSpec(parsed as GraphicSpec);
  fillForm();
  draw();
});

// "New" asks inline, then offers a blank graphic or a sample of each chart type.
const newConfirm = $("new-confirm");
$("new-graphic").addEventListener("click", () => {
  newConfirm.hidden = false;
  $("new-graphic").hidden = true;
});
$("new-no").addEventListener("click", () => {
  newConfirm.hidden = true;
  $("new-graphic").hidden = false;
});
document.querySelectorAll<HTMLButtonElement>("[data-sample]").forEach((button) => {
  button.addEventListener("click", () => {
    newConfirm.hidden = true;
    $("new-graphic").hidden = false;
    spec = button.dataset.sample === "blank" ? createSpec() : starterSpec(button.dataset.sample as ChartType);
    fillForm();
    draw();
  });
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
    return validateSpec(parsed).length ? null : upgradeSpec(parsed);
  } catch {
    return null;
  }
}

fillForm();
draw();
