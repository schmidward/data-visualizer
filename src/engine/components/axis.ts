import type { ScaleLinear, Selection } from "d3";
import { formatTick } from "../format";
import type { NumberFormat, Theme } from "../types";

/**
 * A quiet value axis for horizontal charts: light vertical gridlines with
 * tick labels along the top, and a darker line at zero.
 */
export function drawValueAxis(
  g: Selection<SVGGElement, unknown, null, undefined>,
  scale: ScaleLinear<number, number>,
  opts: { height: number; format: NumberFormat; theme: Theme; tickCount: number; fontFamily: string },
): void {
  const ticks = scale.ticks(opts.tickCount);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const axis = g.append("g").attr("class", "dv-axis").attr("aria-hidden", "true");

  const tick = axis
    .selectAll("g")
    .data(ticks)
    .join("g")
    .attr("transform", (d) => `translate(${Math.round(scale(d)) + 0.5},0)`);

  tick
    .append("line")
    .attr("y1", 0)
    .attr("y2", opts.height)
    .attr("stroke", (d) => (d === 0 ? opts.theme.colors.axis : opts.theme.colors.grid))
    .attr("stroke-width", 1);

  tick
    .append("text")
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .attr("font-family", opts.fontFamily)
    .attr("font-size", 12)
    .attr("fill", opts.theme.colors.textMuted)
    .text((d) => formatTick(d, opts.format, step));
}
