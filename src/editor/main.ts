import {
  ENGINE_VERSION,
  bestJoin,
  createSpec,
  graphicSVG,
  featureProperties,
  featureValue,
  guessLatLon,
  guessNameProperty,
  joinReport,
  ArcgisUnreachableError,
  arcgisDownloadUrl,
  loadArcgisLayer,
  loadBoundary,
  defaultTheme,
  numericColumns,
  paletteColors,
  parseTable,
  render,
  toCSV,
  upgradeSpec,
  validateSpec,
  withData,
  type Boundary,
  type GraphicSpec,
  type GraphicText,
} from "../engine";
import { BUILT_IN_BOUNDARIES } from "../boundaries";
import { SOCIAL_SIZES, download, embedCode, embedFolder, graphicPNG, socialPNG } from "./export";
import { starterSpec, type SampleName } from "./sample";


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
const mapHighlightList = $<HTMLDivElement>("map-highlight-list");
const boundarySelect = $<HTMLSelectElement>("map-boundary");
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
  fillMap();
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
  const current = new Map(spec.bars.highlight.map((h) => [h.label, h.color]));
  const hidden = new Set(spec.bars.hideValues);

  valueList.querySelector(".chip-list")!.replaceChildren(
    ...labels.map((label) => {
      const wrap = Object.assign(document.createElement("label"), { className: "chip" });
      wrap.append(Object.assign(document.createElement("input"), { type: "checkbox", value: label, checked: !hidden.has(label) }), document.createTextNode(label));
      return wrap;
    }),
  );

  fillHighlights(highlightList, labels, current, "hl");
}

/** Rows of color swatches, one per label: ∅ for gray, or a palette slot. */
function fillHighlights(list: HTMLElement, labels: string[], current: Map<string, number>, prefix: string): void {
  const palette = colors();
  list.classList.toggle("long", labels.length > 14);
  list.replaceChildren(
    ...labels.map((label, row) => {
      const line = Object.assign(document.createElement("div"), { className: "hl-row" });
      line.dataset.label = label;
      const swatches = Object.assign(document.createElement("div"), { className: "hl-swatches" });
      swatches.setAttribute("role", "radiogroup");
      swatches.setAttribute("aria-label", `Color for ${label}`);
      for (const slot of [-1, ...palette.map((_, i) => i)]) {
        const radio = Object.assign(document.createElement("input"), {
          type: "radio",
          name: `${prefix}-${row}`,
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

function readHighlights(list: HTMLElement): { label: string; color: number }[] {
  return [...list.querySelectorAll<HTMLDivElement>(".hl-row")].flatMap((line) => {
    const color = Number(line.querySelector<HTMLInputElement>("input:checked")?.value ?? -1);
    return color >= 0 ? [{ label: line.dataset.label ?? "", color }] : [];
  });
}

// --- Maps -------------------------------------------------------------------

const isMap = () => spec.type === "map";
const areaNames = () => {
  const b = spec.map.boundary;
  if (!b) return [];
  return [...new Set(b.features.map((f) => featureValue(f, spec.map.nameProperty || spec.map.joinProperty)))].filter(Boolean).sort((a, b) => a.localeCompare(b));
};

function builtInId(boundary: Boundary | null): string {
  if (!boundary) return "none";
  const match = BUILT_IN_BOUNDARIES.find((b) => b.boundary.name === boundary.name && b.boundary.features.length === boundary.features.length);
  return match ? match.id : "custom";
}

/** Fill the map controls from the spec. */
function fillMap(): void {
  const m = spec.map;
  $<HTMLSelectElement>("map-kind").value = m.kind;
  boundarySelect.replaceChildren(
    ...BUILT_IN_BOUNDARIES.map((b) => new Option(`${b.boundary.name} (built in)`, b.id)),
    ...(m.boundary && builtInId(m.boundary) === "custom" ? [new Option(`${m.boundary.name} (uploaded)`, "custom")] : []),
    ...(m.kind === "dots" ? [new Option("None (dots only)", "none")] : []),
  );
  boundarySelect.value = builtInId(m.boundary);
  const props = m.boundary ? featureProperties(m.boundary) : [];
  $<HTMLSelectElement>("map-join").replaceChildren(...props.map((p) => new Option(p, p)));
  $<HTMLSelectElement>("map-join").value = m.joinProperty;
  $<HTMLSelectElement>("map-name").replaceChildren(...props.map((p) => new Option(p, p)));
  $<HTMLSelectElement>("map-name").value = m.nameProperty;
  const numberCols = numericColumns(spec.columns, spec.data);
  for (const id of ["map-lat", "map-lon"]) {
    $<HTMLSelectElement>(id).replaceChildren(new Option("Choose a column", ""), ...numberCols.map((c) => new Option(c, c)));
  }
  $<HTMLSelectElement>("map-lat").value = m.latColumn;
  $<HTMLSelectElement>("map-lon").value = m.lonColumn;
  $<HTMLSelectElement>("map-size").replaceChildren(
    new Option("Same size for every dot", ""),
    ...numberCols.filter((c) => c !== m.latColumn && c !== m.lonColumn).map((c) => new Option(c, c)),
  );
  $<HTMLSelectElement>("map-size").value = m.sizeColumn;
  $("map-steps").value = String(m.steps);
  $<HTMLSelectElement>("map-breaks").value = m.breaks;
  $("map-labels").checked = m.labels;
  const dots = m.kind === "dots";
  $("map-labels-text").textContent = dots ? "Label dots (highlighted ones, if any)" : "Label highlighted areas";
  $("map-hl-title").textContent = dots ? "Highlight dots" : "Highlight areas";
  // Picked ones first, so they're easy to find in a long list of areas.
  const picked = new Map(m.highlight.map((h) => [h.label, h.color]));
  const names = dots ? categories() : areaNames();
  fillHighlights(mapHighlightList, [...names.filter((n) => picked.has(n)), ...names.filter((n) => !picked.has(n))], picked, "mhl");
  fillJoinReport();
}

function fillJoinReport(): void {
  const m = spec.map;
  const box = $("join-report");
  if (!m.boundary || m.kind === "dots" || !spec.data.length || !m.joinProperty) {
    box.textContent = m.boundary ? "" : "Pick or upload boundaries to draw a map.";
    return;
  }
  const r = joinReport(m.boundary, spec.data, spec.categoryColumn, m.joinProperty, m.nameProperty);
  const list = (items: string[]) => (items.length > 6 ? `${items.slice(0, 6).join(", ")} and ${items.length - 6} more` : items.join(", "));
  const parts = [`${r.matched} of ${m.boundary.features.length} areas matched a row.`];
  if (r.unmatchedRows.length) parts.push(`Rows with no area: ${list(r.unmatchedRows)}.`);
  if (m.kind === "choropleth" && r.unmatchedAreas.length && r.unmatchedAreas.length < m.boundary.features.length) parts.push(`Areas with no row: ${list(r.unmatchedAreas)}.`);
  box.textContent = parts.join(" ");
}

/** After new data or a new boundary, line up the join and coordinate columns. */
function autoMap(): void {
  const m = spec.map;
  if (!m.boundary && m.kind !== "dots") {
    const first = BUILT_IN_BOUNDARIES[0];
    spec = { ...spec, map: { ...m, boundary: first.boundary, joinProperty: first.joinProperty, nameProperty: first.nameProperty } };
  }
  const map = spec.map;
  if (map.kind === "dots") {
    const guess = guessLatLon(spec.columns);
    const latColumn = spec.columns.includes(map.latColumn) ? map.latColumn : guess.lat;
    const lonColumn = spec.columns.includes(map.lonColumn) ? map.lonColumn : guess.lon;
    const valueColumns = spec.valueColumns.filter((c) => c !== latColumn && c !== lonColumn);
    const nums = numericColumns(spec.columns, spec.data).filter((c) => c !== latColumn && c !== lonColumn && c !== spec.categoryColumn);
    spec = { ...spec, valueColumns: valueColumns.length ? valueColumns : nums.slice(0, 1), map: { ...map, latColumn, lonColumn, sizeColumn: spec.columns.includes(map.sizeColumn) ? map.sizeColumn : "" } };
    return;
  }
  if (!map.boundary || !spec.data.length) return;
  const current = map.joinProperty && spec.categoryColumn ? joinReport(map.boundary, spec.data, spec.categoryColumn, map.joinProperty, map.nameProperty).matched : 0;
  if (current === 0) {
    const best = bestJoin(map.boundary, spec.columns, spec.data);
    if (best) {
      const valueColumns = spec.valueColumns.filter((c) => c !== best.column);
      const nums = numericColumns(spec.columns, spec.data).filter((c) => c !== best.column);
      spec = { ...spec, categoryColumn: best.column, valueColumns: valueColumns.length ? valueColumns : nums.slice(0, 1), map: { ...map, joinProperty: best.property } };
    }
  }
  if (!spec.map.nameProperty) spec = { ...spec, map: { ...spec.map, nameProperty: guessNameProperty(spec.map.boundary!) } };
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
  const kind = spec.map.kind;
  const tests: Record<string, () => boolean> = {
    bars: isBars,
    line: () => spec.type === "line",
    map: isMap,
    notmap: () => !isMap(),
    multi: () => multi,
    single: () => !multi,
    areas: () => kind !== "dots",
    choropleth: () => kind === "choropleth",
    dots: () => kind === "dots",
    nochoro: () => kind !== "choropleth",
  };
  document.querySelectorAll<HTMLElement>("[data-show]").forEach((el) => {
    el.hidden = !el.dataset.show!.split(" ").every((n) => tests[n]?.() ?? true);
  });
  valueList.hidden = !isBars() || !spec.bars.showValues;
  $("fraction-row").hidden = spec.format.style !== "percent";
  $("category-label").textContent = isMap()
    ? kind === "dots"
      ? "Dot names"
      : "Area key (matches the map)"
    : spec.type === "line"
      ? "X axis (dates, years or labels)"
      : spec.type === "column"
        ? "Categories"
        : "Labels";
  $("values-hint").textContent = !isMap()
    ? "(pick one or more; each becomes a color)"
    : kind === "choropleth"
      ? "(the first one colors the map; all show in the tooltip)"
      : "(shown in the tooltip)";
}

// --- Form → spec ------------------------------------------------------------

function readForm(): void {
  const num = (id: string) => ($(id).value.trim() === "" ? null : Number($(id).value));
  const text: GraphicText = {};
  for (const field of TEXT_FIELDS) {
    const value = $<HTMLInputElement | HTMLTextAreaElement>(`text-${field}`).value.trim();
    if (value) text[field] = value;
  }
  const type = (document.querySelector<HTMLInputElement>('input[name="chart-type"]:checked')?.value ?? "bar") as GraphicSpec["type"];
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
      highlight: readHighlights(highlightList),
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
    map: {
      ...spec.map,
      kind: $<HTMLSelectElement>("map-kind").value as GraphicSpec["map"]["kind"],
      joinProperty: $<HTMLSelectElement>("map-join").value || spec.map.joinProperty,
      nameProperty: $<HTMLSelectElement>("map-name").value || spec.map.nameProperty,
      steps: Math.min(Math.max(Math.round(Number($("map-steps").value)) || 5, 3), 7),
      breaks: $<HTMLSelectElement>("map-breaks").value as GraphicSpec["map"]["breaks"],
      labels: $("map-labels").checked,
      latColumn: $<HTMLSelectElement>("map-lat").value,
      lonColumn: $<HTMLSelectElement>("map-lon").value,
      sizeColumn: $<HTMLSelectElement>("map-size").value,
      highlight: readHighlights(mapHighlightList),
    },
  };
}

// --- Drawing ----------------------------------------------------------------

function draw(): void {
  preview.style.width = `${previewWidth}px`;
  const ready = isMap() ? Boolean(spec.map.boundary) || spec.map.kind === "dots" : spec.valueColumns.length > 0;
  if (!ready) {
    preview.replaceChildren(
      Object.assign(document.createElement("p"), {
        className: "hint",
        textContent: isMap() ? "Pick or upload boundaries to draw a map." : "Add data with at least one column of numbers to see a chart.",
      }),
    );
    return;
  }
  render(preview, spec, { width: previewWidth });
  saveDraft();
  queueEmbedRefresh();
}

function onDataChange(): void {
  const { columns, rows } = parseTable(dataInput.value);
  spec = withData(spec, columns, rows);
  if (isMap()) autoMap();
  fillColumns();
  fillPerCategory();
  fillAnnotations();
  fillMap();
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
  if (target === boundarySelect || target.id === "boundary-file" || target.id === "arcgis-url") return;
  const previousType = spec.type;
  const previousKind = spec.map.kind;
  readForm();
  if (spec.type !== previousType) {
    // The axis range fields show the new chart type's own range.
    const range = spec.type === "line" ? spec.line : spec.bars;
    $("axis-min").value = range.min === null ? "" : String(range.min);
    $("axis-max").value = range.max === null ? "" : String(range.max);
  }
  if (target === categorySelect) spec = withData(spec, spec.columns, spec.data);
  const mapChanged = isMap() && (spec.type !== previousType || spec.map.kind !== previousKind);
  if (mapChanged) autoMap();
  if (mapChanged || target === categorySelect || target.id === "palette" || seriesList.contains(target)) {
    fillColumns();
    fillPerCategory();
    fillAnnotations();
  }
  if (mapChanged || ["map-join", "map-name", "map-lat", "map-lon", "palette"].includes(target.id) || target === categorySelect || target.id === "map-kind") fillMap();
  updateVisibility();
  draw();
});
$("settings").addEventListener("submit", (event) => event.preventDefault());

boundarySelect.addEventListener("change", () => {
  const choice = boundarySelect.value;
  const built = BUILT_IN_BOUNDARIES.find((b) => b.id === choice);
  if (built) spec = { ...spec, map: { ...spec.map, boundary: built.boundary, joinProperty: built.joinProperty, nameProperty: built.nameProperty, highlight: [] } };
  else if (choice === "none") spec = { ...spec, map: { ...spec.map, boundary: null, highlight: [] } };
  autoMap();
  fillColumns();
  fillMap();
  updateVisibility();
  draw();
});

/** Put a newly loaded boundary into the graphic and line the data up with it. */
function useBoundary(boundary: Boundary): void {
  spec = { ...spec, map: { ...spec.map, boundary, joinProperty: "", nameProperty: guessNameProperty(boundary), highlight: [] } };
  autoMap();
  fillColumns();
  fillMap();
  updateVisibility();
  draw();
}

$("arcgis-load").addEventListener("click", async () => {
  const status = $("arcgis-status");
  const button = $<HTMLButtonElement>("arcgis-load");
  const url = $("arcgis-url").value;
  if (!url.trim()) return;
  button.disabled = true;
  status.textContent = "Loading shapes from the map server…";
  try {
    const boundary = await loadArcgisLayer(url);
    status.textContent = `Loaded ${boundary.features.length} areas from "${boundary.name}". They're saved in the graphic, so it won't depend on that server later.`;
    useBoundary(boundary);
  } catch (error) {
    status.textContent = (error as Error).message;
    if (error instanceof ArcgisUnreachableError) {
      // Opening the link directly isn't blocked, so offer the file as a download to upload.
      const link = Object.assign(document.createElement("a"), { href: arcgisDownloadUrl(url), target: "_blank", rel: "noopener", textContent: "Open the shapes as a file" });
      status.append(
        " ",
        link,
        ", save it (for example as wards.geojson), then use Upload boundaries above. Layers with more areas than the server sends at once may need a GeoJSON export from the site instead.",
      );
    }
  } finally {
    button.disabled = false;
  }
});
$("arcgis-url").addEventListener("keydown", (event) => {
  if ((event as KeyboardEvent).key === "Enter") {
    event.preventDefault();
    $("arcgis-load").click();
  }
});

$("boundary-file").addEventListener("change", async (event) => {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  field.value = "";
  if (!file) return;
  let boundary: Boundary;
  try {
    boundary = loadBoundary(JSON.parse(await file.text()), file.name.replace(/\.(geo|topo)?json$/i, ""));
  } catch (error) {
    showMessage(error instanceof SyntaxError ? "That boundary file isn't valid JSON." : `Couldn't use that boundary file. ${(error as Error).message}`);
    return;
  }
  showMessage(file.size > 3_000_000 ? "This boundary file is large, so the graphic will be too. A simplified file (for example from mapshaper.org) keeps embeds fast." : "");
  useBoundary(boundary);
});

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
    spec = button.dataset.sample === "blank" ? createSpec() : starterSpec(button.dataset.sample as SampleName);
    fillForm();
    draw();
  });
});

// --- Export -----------------------------------------------------------------

let embedTimer: number | undefined;
function queueEmbedRefresh(): void {
  window.clearTimeout(embedTimer);
  embedTimer = window.setTimeout(refreshEmbedCode, 400);
}

const PUBLISH_URL_KEY = "dv-publish-urls";
const exportStatus = $("export-status");
const publishInput = $("publish-url");

/** Folder addresses are remembered per graphic (by slug) in this browser only. */
function publishUrls(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(PUBLISH_URL_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function refreshEmbedCode(): void {
  publishInput.value = publishUrls()[spec.slug] ?? publishInput.value;
  const height = graphicSVG(spec, 600, { padding: 0 }).height + 2;
  $<HTMLTextAreaElement>("embed-code").value = embedCode(spec, publishInput.value, height);
}

publishInput.addEventListener("input", () => {
  try {
    localStorage.setItem(PUBLISH_URL_KEY, JSON.stringify({ ...publishUrls(), [spec.slug]: publishInput.value.trim() }));
  } catch {
    // Not remembered; the field still works for this session.
  }
  refreshEmbedCode();
});

/** Run an export, keeping the button disabled while it works and reporting the result. */
async function runExport(button: HTMLButtonElement, working: string, job: () => Promise<string>): Promise<void> {
  button.disabled = true;
  exportStatus.textContent = working;
  try {
    exportStatus.textContent = await job();
  } catch (error) {
    exportStatus.textContent = `Export failed: ${(error as Error).message}`;
  } finally {
    button.disabled = false;
  }
}

const fileBase = () => spec.slug || "graphic";

$<HTMLButtonElement>("export-embed").addEventListener("click", (event) =>
  runExport(event.currentTarget as HTMLButtonElement, "Building the embed folder…", async () => {
    readForm();
    const response = await fetch("./embed-runtime.js");
    if (!response.ok) throw new Error("the embed engine file is missing from this site.");
    const { zip, code } = await embedFolder(spec, await response.text(), publishInput.value);
    $<HTMLTextAreaElement>("embed-code").value = code;
    download(zip, `${fileBase()}.zip`);
    return `Downloaded ${fileBase()}.zip. Unzip it, upload the "${fileBase()}" folder to your host, then use the embed code below.`;
  }),
);
$<HTMLButtonElement>("export-png").addEventListener("click", (event) =>
  runExport(event.currentTarget as HTMLButtonElement, "Drawing the PNG…", async () => {
    download(await graphicPNG(spec, { width: previewWidth }), `${fileBase()}-${previewWidth}.png`);
    return `Downloaded a ${previewWidth * 2}-pixel-wide PNG (2× for sharp screens).`;
  }),
);
for (const size of ["portrait", "square"] as const) {
  $<HTMLButtonElement>(`export-social-${size}`).addEventListener("click", (event) =>
    runExport(event.currentTarget as HTMLButtonElement, "Drawing the social image…", async () => {
      download(await socialPNG(spec, size), `${fileBase()}-${size}.png`);
      return `Downloaded ${SOCIAL_SIZES[size].label}.`;
    }),
  );
}
$<HTMLButtonElement>("export-svg").addEventListener("click", () => {
  const { svg } = graphicSVG(spec, previewWidth, { padding: 16 });
  download(new Blob([svg], { type: "image/svg+xml" }), `${fileBase()}.svg`);
  exportStatus.textContent = "Downloaded an SVG. Text stays editable; install Source Sans 3 and Source Serif 4 for the exact fonts.";
});
$("copy-embed").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($<HTMLTextAreaElement>("embed-code").value);
    exportStatus.textContent = "Embed code copied.";
  } catch {
    $<HTMLTextAreaElement>("embed-code").select();
    exportStatus.textContent = "Press Ctrl+C (or ⌘C) to copy the selected code.";
  }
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
