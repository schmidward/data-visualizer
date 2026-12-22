import { strToU8, zipSync } from "fflate";
import { defaultTheme, graphicSVG, toCSV, type GraphicSpec, type Theme } from "../engine";

const escapeHTML = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Width the fallback image and the embed's starting height are made at. */
export const FALLBACK_WIDTH = 600;

/** Social image sizes, in pixels. */
export const SOCIAL_SIZES = {
  portrait: { width: 1080, height: 1350, label: "Social, 4:5 (1080 × 1350)" },
  square: { width: 1080, height: 1080, label: "Social, square (1080 × 1080)" },
} as const;

/**
 * The page inside the iframe: the graphic's settings plus a frozen copy of the
 * engine, so later engine changes never alter a published graphic.
 */
export function embedPage(spec: GraphicSpec, runtime: string, theme: Theme = defaultTheme): string {
  const json = JSON.stringify(spec).replace(/</g, "\\u003c");
  const script = runtime.replace(/<\/script/gi, "<\\/script");
  const title = spec.text.headline || spec.slug || "Graphic";
  const fonts = theme.fontStylesheet ? `<link rel="stylesheet" href="${escapeHTML(theme.fontStylesheet)}" />` : "";
  const alt = spec.text.altText || spec.text.headline || "Graphic";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHTML(title)}</title>
${fonts}
<style>html, body { margin: 0; padding: 0; background: ${theme.colors.surface}; } #dv-graphic { padding: 1px 0; } #dv-graphic img { display: block; max-width: 100%; height: auto; }</style>
</head>
<body>
<div id="dv-graphic"><img src="fallback.png" alt="${escapeHTML(alt)}" /></div>
<script type="application/json" id="dv-spec">${json}</script>
<script>${script}</script>
</body>
</html>
`;
}

/** Where the iframe points: the folder URL, with index.html added when needed. */
export function embedSrc(folderUrl: string): string {
  const url = folderUrl.trim();
  if (!url) return "";
  return /\.html?$/i.test(url) ? url : `${url.replace(/\/+$/, "")}/index.html`;
}

/**
 * The code to paste into a CMS. The small script resizes the iframe to the
 * graphic's height; if a CMS strips scripts, the starting height still fits a
 * typical article width.
 */
export function embedCode(spec: GraphicSpec, folderUrl: string, startHeight: number): string {
  const id = `dv-${(spec.slug || "graphic").replace(/[^a-z0-9-]/gi, "")}`;
  const src = embedSrc(folderUrl) || "PASTE-THE-FOLDER-ADDRESS-HERE/index.html";
  const title = spec.text.headline || "Graphic";
  return `<iframe id="${id}" src="${escapeHTML(src)}" title="${escapeHTML(title)}" style="width:100%;height:${Math.ceil(startHeight)}px;border:0;" scrolling="no" loading="lazy"></iframe>
<script>(function(){var f=document.getElementById("${id}");window.addEventListener("message",function(e){if(f&&e.source===f.contentWindow&&e.data&&e.data.type==="dv:height"){f.style.height=e.data.height+"px";}});})();</script>`;
}

let fontCache: Promise<string> | null = null;

/**
 * @font-face rules with the font files embedded, so text in PNGs uses the
 * theme's fonts. Only the Latin subsets are fetched. Falls back to "" (system
 * fonts) if the fonts can't be loaded.
 */
export function embeddedFontCSS(theme: Theme = defaultTheme): Promise<string> {
  if (!theme.fontStylesheet) return Promise.resolve("");
  fontCache ??= (async () => {
    try {
      const css = await (await fetch(theme.fontStylesheet!)).text();
      const blocks = css.match(/@font-face\s*{[^}]*}/g) ?? [];
      const latin = blocks.filter((b) => /unicode-range:[^;]*U\+0000-00FF/i.test(b) || !/unicode-range/i.test(b));
      const inlined = await Promise.all(
        latin.map(async (block) => {
          const url = /url\(([^)]+)\)/.exec(block)?.[1]?.replace(/["']/g, "");
          if (!url || !/^https:/.test(url)) return "";
          const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
          let binary = "";
          for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return block.replace(/url\([^)]+\)/, `url(data:font/woff2;base64,${btoa(binary)})`);
        }),
      );
      return inlined.join("\n");
    } catch {
      return "";
    }
  })();
  return fontCache;
}

/**
 * Draw the graphic to a PNG at `scale` (2 = sharp on high-density screens).
 * With `frame`, the graphic is centered on a canvas of that size, shrunk if
 * needed to fit; used for social images.
 */
export async function graphicPNG(
  spec: GraphicSpec,
  opts: { width: number; scale?: number; padding?: number; frame?: { width: number; height: number } },
): Promise<Blob> {
  const scale = opts.scale ?? 2;
  const fontCSS = await embeddedFontCSS();
  const out = graphicSVG(spec, opts.width, { padding: opts.padding ?? 16, fontCSS });
  const image = await loadSVG(out.svg);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  if (opts.frame) {
    canvas.width = opts.frame.width;
    canvas.height = opts.frame.height;
    ctx.fillStyle = defaultTheme.colors.surface;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const fit = Math.min(canvas.width / out.width, canvas.height / out.height);
    const w = out.width * fit;
    const h = out.height * fit;
    ctx.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  } else {
    canvas.width = Math.round(out.width * scale);
    canvas.height = Math.round(out.height * scale);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}

/** Social images: lay the graphic out at the frame's width (in CSS pixels at 2x), then fit it in the frame. */
export function socialPNG(spec: GraphicSpec, size: keyof typeof SOCIAL_SIZES): Promise<Blob> {
  const frame = SOCIAL_SIZES[size];
  return graphicPNG(spec, { width: frame.width / 2, padding: 28, frame });
}

function loadSVG(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't draw the graphic as an image."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** The folder to upload, as a .zip: the embed page plus image, SVG, data and settings. */
export async function embedFolder(spec: GraphicSpec, runtime: string, folderUrl: string): Promise<{ zip: Blob; code: string }> {
  const slug = spec.slug || "graphic";
  const png = await graphicPNG(spec, { width: FALLBACK_WIDTH, padding: 0 });
  const svg = graphicSVG(spec, FALLBACK_WIDTH, { padding: 0 });
  const code = embedCode(spec, folderUrl, svg.height + 2);
  const files: Record<string, Uint8Array> = {
    [`${slug}/index.html`]: strToU8(embedPage(spec, runtime)),
    [`${slug}/fallback.png`]: new Uint8Array(await png.arrayBuffer()),
    [`${slug}/${slug}.svg`]: strToU8(svg.svg),
    [`${slug}/data.csv`]: strToU8(toCSV(spec.columns, spec.data)),
    [`${slug}/${slug}.json`]: strToU8(JSON.stringify(spec, null, 2)),
    [`${slug}/EMBED.txt`]: strToU8(
      `Upload this whole folder to your web host, then paste this code where the graphic should appear.\n` +
        `If the address below says PASTE-THE-FOLDER-ADDRESS-HERE, replace it with the folder's web address.\n\n${code}\n`,
    ),
  };
  return { zip: new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), code };
}

export function download(blob: Blob, name: string): void {
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
