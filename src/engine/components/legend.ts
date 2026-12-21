/**
 * A key of colored swatches above the chart, for charts with two or more
 * series. Built in HTML so it wraps naturally on narrow screens.
 */
export function buildLegend(items: { name: string; color: string }[], shape: "box" | "line" = "box"): HTMLElement {
  const list = document.createElement("ul");
  list.className = "dv-legend";
  for (const item of items) {
    const entry = document.createElement("li");
    const swatch = document.createElement("span");
    swatch.className = shape === "line" ? "dv-legend-line" : "dv-legend-box";
    swatch.style.background = item.color;
    entry.append(swatch, document.createTextNode(item.name));
    list.append(entry);
  }
  return list;
}
