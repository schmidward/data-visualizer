/**
 * A single tooltip shared by every mark in a chart. Shows on hover and on
 * keyboard focus, so readers without a mouse get the same information.
 */
export interface Tooltip {
  /** Show `gap` px right of `anchor`; when that would run off the chart, sit just above it instead. */
  show(anchor: Element, lines: { label: string; value: string }, gap?: number): void;
  hide(): void;
}

export function createTooltip(container: HTMLElement): Tooltip {
  const tip = document.createElement("div");
  tip.className = "dv-tooltip";
  tip.setAttribute("role", "status");
  tip.hidden = true;
  const title = document.createElement("div");
  title.className = "dv-tooltip-label";
  const value = document.createElement("div");
  value.className = "dv-tooltip-value";
  tip.append(title, value);
  container.style.position = "relative";
  container.append(tip);

  return {
    show(anchor, lines, gap = 22) {
      title.textContent = lines.label;
      value.textContent = lines.value;
      tip.hidden = false;
      const box = container.getBoundingClientRect();
      const mark = anchor.getBoundingClientRect();
      const right = mark.right - box.left + gap;
      if (right + tip.offsetWidth <= box.width) {
        tip.style.left = `${right}px`;
        tip.style.top = `${mark.top - box.top + mark.height / 2 - tip.offsetHeight / 2}px`;
      } else {
        // No room to the right (the longest bars): float above the value, never over the bar.
        tip.style.left = `${Math.max(Math.min(mark.right - box.left - tip.offsetWidth, box.width - tip.offsetWidth), 0)}px`;
        tip.style.top = `${mark.top - box.top - tip.offsetHeight - 6}px`;
      }
    },
    hide() {
      tip.hidden = true;
    },
  };
}
