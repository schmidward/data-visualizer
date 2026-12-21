import { smartQuotes } from "../format";
import type { GraphicText } from "../types";

/**
 * Build the news-style frame around a chart: topline, headline, description and
 * chart label above; notes, source, credit and the data link below.
 * All text is set with textContent, so data and labels can never inject markup.
 */
export interface Frame {
  root: HTMLElement;
  /** Element the chart draws into. */
  body: HTMLElement;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = smartQuotes(text);
  return node;
}

export function buildFrame(text: GraphicText, opts: { dataHref?: string; dataFileName?: string }): Frame {
  const root = el("figure", "dv-figure");

  const header = el("header", "dv-header");
  if (text.topline) header.append(el("p", "dv-topline", text.topline));
  if (text.headline) header.append(el("h2", "dv-headline", text.headline));
  if (text.description) header.append(el("p", "dv-description", text.description));
  if (header.childElementCount) root.append(header);

  if (text.chartLabel) root.append(el("p", "dv-chart-label", text.chartLabel));

  const body = el("div", "dv-chart");
  if (text.altText) {
    body.setAttribute("role", "img");
    body.setAttribute("aria-label", text.altText);
  }
  root.append(body);

  const footer = el("figcaption", "dv-footer");
  if (text.notes) {
    const notes = el("p", "dv-notes");
    notes.append(el("strong", "", "Note: "), document.createTextNode(smartQuotes(text.notes)));
    footer.append(notes);
  }
  const credits = el("p", "dv-credits");
  if (text.source) {
    const source = el("span", "dv-source", "Source: ");
    const href = safeUrl(text.sourceUrl);
    if (href) {
      const link = el("a", "dv-source-link", text.source);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      source.append(link);
    } else {
      source.append(document.createTextNode(smartQuotes(text.source)));
    }
    credits.append(source);
  }
  if (text.credit) credits.append(el("span", "dv-credit", `Credit: ${text.credit}`));
  if (opts.dataHref) {
    const link = el("a", "dv-data-link", "Get the data");
    link.href = opts.dataHref;
    link.download = opts.dataFileName ?? "data.csv";
    credits.append(link);
  }
  if (credits.childElementCount) footer.append(credits);
  if (footer.childElementCount) root.append(footer);

  return { root, body };
}

/** Accept only absolute http(s) links, so a pasted javascript: or data: URL can't run. */
export function safeUrl(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
