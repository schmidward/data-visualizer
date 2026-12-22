import { describe, expect, it } from "vitest";
import { createSpec, graphicSVG, parseTable, withData } from "../src/engine";
import { embedCode, embedPage, embedSrc } from "../src/editor/export";

function sample() {
  const { columns, rows } = parseTable("City,Pop\nA,10\nB,30");
  return withData(createSpec({ slug: "test-graphic", text: { topline: "Top", headline: "Head </script><b>", description: "Desc", source: "Census", credit: "Me", notes: "A note" } }), columns, rows);
}

describe("whole-graphic SVG", () => {
  it("includes the words and the chart, without interactive parts", () => {
    const { svg, height } = graphicSVG(sample(), 600);
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    const words = doc.documentElement.textContent ?? "";
    for (const piece of ["TOP", "Head </script><b>", "Desc", "Note: A note", "Source: Census", "Credit: Me"]) expect(words).toContain(piece);
    expect(words).not.toContain("Get the data");
    expect(doc.querySelectorAll("svg svg")).toHaveLength(1);
    expect(doc.querySelector("[tabindex]")).toBeNull();
    expect(height).toBeGreaterThan(100);
  });
});

describe("embed page", () => {
  it("inlines settings and engine safely", () => {
    const html = embedPage(sample(), "console.log('</script>')");
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    expect(html).toContain("\\u003c/script>\\u003cb>");
    expect(html).toContain("<title>Head &lt;/script&gt;&lt;b&gt;</title>");
    expect(html).toContain('src="fallback.png"');
    const json = /<script type="application\/json" id="dv-spec">(.*?)<\/script>/s.exec(html)![1];
    expect(JSON.parse(json).slug).toBe("test-graphic");
  });
});

describe("embed code", () => {
  it("points at the folder's index.html and resizes only from its own iframe", () => {
    expect(embedSrc("https://x.github.io/graphics/a/")).toBe("https://x.github.io/graphics/a/index.html");
    expect(embedSrc("https://x.github.io/graphics/a/page.html")).toBe("https://x.github.io/graphics/a/page.html");
    const code = embedCode(sample(), "https://x.github.io/graphics/a", 480);
    expect(code).toContain('id="dv-test-graphic"');
    expect(code).toContain('src="https://x.github.io/graphics/a/index.html"');
    expect(code).toContain("height:480px");
    expect(code).toContain("e.source===f.contentWindow");
    expect(code).toContain('title="Head &lt;/script&gt;&lt;b&gt;"');
  });
  it("leaves a clear placeholder without a folder address", () => {
    expect(embedCode(sample(), "", 400)).toContain("PASTE-THE-FOLDER-ADDRESS-HERE/index.html");
  });
});
