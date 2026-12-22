/**
 * The script inside every exported graphic. It holds a frozen copy of the
 * engine, draws the graphic from the settings embedded in the page, redraws
 * on resize, and tells the host page its height so the iframe fits exactly.
 */
import { renderResponsive, upgradeSpec, type GraphicSpec } from "../engine";

const settings = document.getElementById("dv-spec");
const target = document.getElementById("dv-graphic");
if (settings && target) {
  const spec = upgradeSpec(JSON.parse(settings.textContent ?? "{}") as GraphicSpec);
  target.replaceChildren();
  renderResponsive(target, spec);

  let last = 0;
  const report = () => {
    const height = Math.ceil(document.documentElement.getBoundingClientRect().height);
    if (height === last || window.parent === window) return;
    last = height;
    // Height is not sensitive, so any host page may read it.
    window.parent.postMessage({ type: "dv:height", slug: spec.slug, height }, "*");
  };
  new ResizeObserver(report).observe(document.body);
  window.addEventListener("load", report);
  document.fonts?.ready.then(report);
}
