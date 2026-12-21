import { describe, expect, it } from "vitest";
import { geoArea } from "d3";
import { arcgisDownloadUrl, arcgisLayerUrl, bestJoin, createSpec, loadArcgisLayer, joinReport, loadBoundary, normalizeKey, parseTable, render, upgradeSpec, withData } from "../src/engine";
import { DEFAULT_MAP } from "../src/engine/spec";
import { sequentialRamp } from "../src/engine/charts/map";

// Two 1x1 degree squares near St. Louis, rings written counterclockwise (RFC 7946 style).
const square = (x: number, y: number) => [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]];
const geojson = {
  type: "FeatureCollection",
  features: [
    { type: "Feature", properties: { GEOID: "01", NAME: "West" }, geometry: { type: "Polygon", coordinates: square(-92, 38) } },
    { type: "Feature", properties: { GEOID: "02", NAME: "East" }, geometry: { type: "Polygon", coordinates: square(-91, 38) } },
    { type: "Feature", properties: { NAME: "A line" }, geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } },
  ],
};

function mapSpec(csv: string, kind: "choropleth" | "outline" | "dots" = "choropleth") {
  const boundary = loadBoundary(geojson, "Test areas");
  const { columns, rows } = parseTable(csv);
  const spec = withData(createSpec({ type: "map" }), columns, rows);
  return { ...spec, map: { ...DEFAULT_MAP, kind, boundary, joinProperty: "GEOID", nameProperty: "NAME" } };
}

describe("loading boundaries", () => {
  it("keeps polygons and fixes ring direction for D3", () => {
    const b = loadBoundary(geojson, "Test");
    expect(b.features).toHaveLength(2);
    expect(geoArea(b.features[0] as never)).toBeLessThan(0.01);
  });
  it("reads TopoJSON", () => {
    const topo = {
      type: "Topology",
      objects: { areas: { type: "GeometryCollection", geometries: [{ type: "Polygon", arcs: [[0]], properties: { NAME: "Box" } }] } },
      arcs: [[[-92, 38], [-91, 38], [-91, 39], [-92, 39], [-92, 38]]],
    };
    const b = loadBoundary(topo, "Topo");
    expect(b.features[0].properties.NAME).toBe("Box");
    expect(geoArea(b.features[0] as never)).toBeLessThan(0.01);
  });
  it("explains files it can't use", () => {
    expect(() => loadBoundary({ hello: 1 }, "x")).toThrow(/GeoJSON or TopoJSON/);
    expect(() => loadBoundary({ type: "FeatureCollection", features: [] }, "x")).toThrow(/no areas/);
  });
});

describe("joining data", () => {
  it("matches keys loosely", () => {
    expect(normalizeKey(" 029510 ")).toBe("29510");
    expect(normalizeKey("St.  Louis")).toBe("st. louis");
  });
  it("finds the best column and property, and reports gaps", () => {
    const { columns, rows } = parseTable("Area,Code,Value\nWest,1,10\nNowhere,9,5");
    const b = loadBoundary(geojson, "Test");
    expect(bestJoin(b, columns, rows)).toMatchObject({ matched: 1 });
    const report = joinReport(b, rows, "Code", "GEOID", "NAME");
    expect(report).toEqual({ matched: 1, unmatchedRows: ["9"], unmatchedAreas: ["East"] });
  });
});

describe("choosing the join", () => {
  it("prefers a field named like the column over internal ids", () => {
    const b = loadBoundary(
      {
        type: "FeatureCollection",
        features: [1, 2].map((n) => ({ type: "Feature", id: n, properties: { OBJECTID: n, WARD: 3 - n }, geometry: { type: "Polygon", coordinates: square(-92 + n, 38) } })),
      },
      "Wards",
    );
    const { columns, rows } = parseTable("Ward,Turnout\n1,30\n2,40");
    expect(bestJoin(b, columns, rows)).toEqual({ column: "Ward", property: "WARD", matched: 2 });
  });
});

describe("map rendering", () => {
  it("colors areas by value with a stepped legend and a no-data pattern", () => {
    const el = document.createElement("div");
    render(el, mapSpec("Code,Value\n01,10"), { width: 600 });
    const areas = [...el.querySelectorAll(".dv-area")];
    expect(areas).toHaveLength(2);
    expect(areas[1].getAttribute("fill")).toMatch(/^url\(#dv-nodata-/);
    expect(el.querySelector(".dv-map-legend")?.textContent).toContain("No data");
    expect(areas[0].getAttribute("aria-label")).toBe("West: 10");
  });
  it("highlights chosen areas and labels them", () => {
    const el = document.createElement("div");
    const spec = mapSpec("Code\n01", "outline");
    render(el, { ...spec, map: { ...spec.map, highlight: [{ label: "East", color: 1 }] } }, { width: 600 });
    const fills = [...el.querySelectorAll(".dv-area")].map((a) => a.getAttribute("fill"));
    expect(new Set(fills).size).toBe(2);
    expect(el.querySelector(".dv-map-labels")?.textContent).toContain("East");
  });
  it("draws a dot per row with coordinates", () => {
    const el = document.createElement("div");
    const spec = mapSpec("City,Pop,lat,lon\nA,10,38.5,-91.5\nB,40,38.6,-90.5\nBad,1,,", "dots");
    render(el, { ...spec, categoryColumn: "City", valueColumns: ["Pop"], map: { ...spec.map, latColumn: "lat", lonColumn: "lon", sizeColumn: "Pop" } }, { width: 600 });
    const dots = [...el.querySelectorAll(".dv-dot")];
    expect(dots).toHaveLength(2);
    expect(Number(dots[0].getAttribute("r"))).toBeGreaterThan(Number(dots[1].getAttribute("r")));
  });
  it("draws nothing without a boundary or dots", () => {
    const el = document.createElement("div");
    render(el, { ...mapSpec("Code,Value\n01,10"), map: { ...DEFAULT_MAP } }, { width: 600 });
    expect(el.querySelector(".dv-map")).toBeNull();
  });
});

describe("map helpers", () => {
  it("builds a light-to-dark ramp", () => {
    const ramp = sequentialRamp("#2a66b0", 5);
    expect(ramp).toHaveLength(5);
    expect(new Set(ramp).size).toBe(5);
  });
  it("gives 0.4 files map defaults", () => {
    const { map: _m, ...old } = createSpec();
    expect(upgradeSpec(old as never).map).toEqual(DEFAULT_MAP);
  });
});

describe("ArcGIS layers", () => {
  const box = (x: number) => [[x, 38], [x, 39], [x + 1, 39], [x + 1, 38], [x, 38]]; // clockwise, Esri outer ring
  const fake = (routes: (url: string) => unknown) => {
    const calls: string[] = [];
    const fetcher = async (url: string) => {
      calls.push(url);
      return { ok: true, status: 200, json: async () => routes(url) };
    };
    return { calls, fetcher };
  };

  it("finds the layer URL in any link to it", () => {
    expect(arcgisLayerUrl("https://example.gov/arcgis/rest/services/WARDS/Wards_2020/MapServer/0/query?where=1=1")).toBe(
      "https://example.gov/arcgis/rest/services/WARDS/Wards_2020/MapServer/0",
    );
    expect(() => arcgisLayerUrl("https://example.gov/arcgis/rest/services")).toThrow(/MapServer\/0/);
    expect(() => arcgisLayerUrl("javascript:alert(1)")).toThrow();
  });

  it("pages through GeoJSON results in latitude and longitude", async () => {
    const { calls, fetcher } = fake((url) => {
      if (url.endsWith("?f=json")) return { name: "Wards 2020", type: "Feature Layer", geometryType: "esriGeometryPolygon", maxRecordCount: 1, supportedQueryFormats: "JSON, geoJSON" };
      const offset = Number(new URL(url).searchParams.get("resultOffset"));
      const feature = { type: "Feature", properties: { WARD: offset + 1 }, geometry: { type: "Polygon", coordinates: [box(-91 + offset)] } };
      return { type: "FeatureCollection", features: offset < 2 ? [feature] : [], exceededTransferLimit: offset < 1 };
    });
    const b = await loadArcgisLayer("https://example.gov/arcgis/rest/services/W/MapServer/0", fetcher);
    expect(b.name).toBe("Wards 2020");
    expect(b.features.map((f) => f.properties.WARD)).toEqual([1, 2]);
    expect(new URL(calls[1]).searchParams.get("outSR")).toBe("4326");
  });

  it("converts Esri JSON from older servers, keeping holes", async () => {
    const hole = [[-90.8, 38.2], [-90.2, 38.2], [-90.2, 38.8], [-90.8, 38.8], [-90.8, 38.2]]; // counterclockwise
    const { fetcher } = fake((url) =>
      url.endsWith("?f=json")
        ? { name: "Old", geometryType: "esriGeometryPolygon", supportedQueryFormats: "JSON", advancedQueryCapabilities: { supportsPagination: false } }
        : { features: [{ attributes: { ID: 7 }, geometry: { rings: [box(-91), hole] } }] },
    );
    const b = await loadArcgisLayer("https://example.gov/x/FeatureServer/3", fetcher);
    const g = b.features[0].geometry;
    expect(g.type).toBe("MultiPolygon");
    expect((g.coordinates as number[][][][])[0]).toHaveLength(2);
    expect(geoArea(b.features[0] as never)).toBeLessThan(0.01);
  });

  it("explains server errors and point layers", async () => {
    const points = fake(() => ({ name: "Stops", type: "Feature Layer", geometryType: "esriGeometryPoint" }));
    await expect(loadArcgisLayer("https://e.gov/a/MapServer/1", points.fetcher)).rejects.toThrow(/points or lines/);
    const broken = { fetcher: async () => { throw new TypeError("Failed to fetch"); } };
    await expect(loadArcgisLayer("https://e.gov/a/MapServer/1", broken.fetcher)).rejects.toThrow(/didn't answer/);
    expect(arcgisDownloadUrl("https://e.gov/a/MapServer/1?f=json")).toMatch(/^https:\/\/e\.gov\/a\/MapServer\/1\/query\?.*outSR=4326.*f=geojson/);
  });
});
