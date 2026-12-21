import { renderBar } from "./charts/bar";
import { renderColumn } from "./charts/column";
import { renderLine } from "./charts/line";
import { renderMap } from "./charts/map";
import { buildFrame } from "./components/frame";
import { toCSV } from "./data";
import { figureCSS } from "./styles";
import { defaultTheme } from "./theme";
import type { GraphicSpec, RenderOptions } from "./types";

const STYLE_ID = "dv-figure-styles";

/**
 * Draw a graphic into a container at a given width, replacing anything
 * already there. Call again with a new width when the container resizes.
 */
export function render(container: HTMLElement, spec: GraphicSpec, options: RenderOptions): void {
  const theme = options.theme ?? defaultTheme;
  injectStyles(container.ownerDocument, figureCSS(theme));

  container.replaceChildren();

  const dataHref = spec.dataDownload && spec.data.length ? csvHref(spec) : undefined;
  const { root, body } = buildFrame(spec.text, { dataHref, dataFileName: `${spec.slug || "data"}.csv` });
  container.append(root);

  const width = Math.max(Math.floor(options.width), 200);
  if (spec.type === "map") {
    renderMap(body, spec, width, theme);
    return;
  }
  if (!spec.valueColumns.length || !spec.data.length) return;
  switch (spec.type) {
    case "bar":
      renderBar(body, spec, width, theme);
      break;
    case "column":
      renderColumn(body, spec, width, theme);
      break;
    case "line":
      renderLine(body, spec, width, theme);
      break;
  }
}

/** Re-render whenever the container's width changes. Returns a function that stops watching. */
export function renderResponsive(container: HTMLElement, spec: GraphicSpec, options: Omit<RenderOptions, "width"> = {}): () => void {
  let lastWidth = -1;
  const draw = () => {
    const width = container.clientWidth;
    if (width === lastWidth || width === 0) return;
    lastWidth = width;
    render(container, spec, { ...options, width });
  };
  const observer = new ResizeObserver(draw);
  observer.observe(container);
  draw();
  return () => observer.disconnect();
}

function injectStyles(doc: Document, css: string): void {
  let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement("style");
    style.id = STYLE_ID;
    doc.head.append(style);
  }
  if (style.textContent !== css) style.textContent = css;
}

/**
 * The reader-facing download. A data: URL keeps each graphic self-contained;
 * published exports (phase 4) will also ship the CSV as its own file.
 */
function csvHref(spec: GraphicSpec): string {
  return `data:text/csv;charset=utf-8,${encodeURIComponent(toCSV(spec.columns, spec.data))}`;
}
