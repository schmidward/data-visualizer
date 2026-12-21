/**
 * A single tooltip shared by every mark in a chart. Shows on hover and on
 * keyboard focus, so readers without a mouse get the same information.
 */
export interface Tooltip {
  show(target: Element, lines: { label: string; value: string }): void;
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
    show(target, lines) {
      title.textContent = lines.label;
      value.textContent = lines.value;
      tip.hidden = false;
      const box = container.getBoundingClientRect();
      const mark = target.getBoundingClientRect();
      const left = Math.min(Math.max(mark.right - box.left + 8, 0), box.width - tip.offsetWidth);
      tip.style.left = `${left}px`;
      tip.style.top = `${mark.top - box.top + mark.height / 2 - tip.offsetHeight / 2}px`;
    },
    hide() {
      tip.hidden = true;
    },
  };
}
