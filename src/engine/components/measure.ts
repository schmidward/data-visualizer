/**
 * Text measurement for layout. Uses a canvas in the browser and falls back to
 * an average character width where no canvas exists (tests, server builds).
 */
let context: CanvasRenderingContext2D | null | undefined;

function getContext(): CanvasRenderingContext2D | null {
  if (context !== undefined) return context;
  try {
    context = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  } catch {
    context = null;
  }
  return context;
}

export function textWidth(text: string, fontSize: number, fontFamily: string, weight = 400): number {
  const ctx = getContext();
  if (ctx) {
    ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
    return ctx.measureText(text).width;
  }
  return text.length * fontSize * (weight >= 600 ? 0.56 : 0.52);
}

/** Break text into lines no wider than maxWidth. A single long word stays whole. */
export function wrapLines(text: string, maxWidth: number, fontSize: number, fontFamily: string, weight = 400): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && textWidth(candidate, fontSize, fontFamily, weight) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}
