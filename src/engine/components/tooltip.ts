/**
 * A single tooltip shared by every mark in a chart. Shows on hover and on
 * keyboard focus, so readers without a mouse get the same information.
 */
export interface TooltipRow {
  name?: string;
  value: string;
  color?: string;
}

export interface Tooltip {
  /**
   * Show `gap` px right of `anchor`. When that would run off the chart, sit
   * just above the anchor instead (or to its left, with `side: "flip"`).
   */
  show(anchor: Element | DOMRect, title: string, rows: TooltipRow[], opts?: { gap?: number; overflow?: "above" | "flip" }): void;
  hide(): void;
}

export function createTooltip(container: HTMLElement): Tooltip {
  const tip = document.createElement("div");
  tip.className = "dv-tooltip";
  tip.setAttribute("role", "status");
  tip.hidden = true;
  container.style.position = "relative";
  container.append(tip);

  return {
    show(anchor, title, rows, opts = {}) {
      const gap = opts.gap ?? 22;
      const head = Object.assign(document.createElement("div"), { className: "dv-tooltip-label", textContent: title });
      const body = rows.map((row) => {
        const line = document.createElement("div");
        line.className = rows.length > 1 || row.name ? "dv-tooltip-row" : "dv-tooltip-value";
        if (row.color) {
          const key = Object.assign(document.createElement("span"), { className: "dv-tooltip-key" });
          key.style.background = row.color;
          line.append(key);
        }
        if (row.name) line.append(Object.assign(document.createElement("span"), { className: "dv-tooltip-name", textContent: row.name }));
        line.append(Object.assign(document.createElement("strong"), { textContent: row.value }));
        return line;
      });
      tip.replaceChildren(head, ...body);
      tip.hidden = false;

      const box = container.getBoundingClientRect();
      const mark = anchor instanceof Element ? anchor.getBoundingClientRect() : anchor;
      const right = mark.right - box.left + gap;
      const middle = mark.top - box.top + mark.height / 2 - tip.offsetHeight / 2;
      if (right + tip.offsetWidth <= box.width) {
        tip.style.left = `${right}px`;
        tip.style.top = `${middle}px`;
      } else if (opts.overflow === "flip") {
        tip.style.left = `${Math.max(mark.left - box.left - gap - tip.offsetWidth, 0)}px`;
        tip.style.top = `${middle}px`;
      } else {
        tip.style.left = `${Math.max(Math.min(mark.right - box.left - tip.offsetWidth, box.width - tip.offsetWidth), 0)}px`;
        tip.style.top = `${mark.top - box.top - tip.offsetHeight - 6}px`;
      }
    },
    hide() {
      tip.hidden = true;
    },
  };
}
