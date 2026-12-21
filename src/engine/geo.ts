import { geoArea } from "d3";
import { feature as topoFeature } from "topojson-client";
import type { Topology } from "topojson-specification";
import type { Boundary, Cell, GeoFeature, Row } from "./types";

/** Coordinates are kept to 5 decimal places (about 1 meter), which keeps files small. */
const PRECISION = 1e5;

/**
 * Turn an uploaded GeoJSON or TopoJSON file into a boundary. Keeps polygon
 * features only, rounds coordinates, and fixes ring direction for D3.
 * Throws an Error with a plain-language message when the file can't be used.
 */
export function loadBoundary(json: unknown, name: string): Boundary {
  const raw = json as { type?: string; objects?: Record<string, unknown>; features?: unknown[] };
  let features: unknown[];
  if (raw?.type === "Topology" && raw.objects) {
    // Use the object with the most shapes; TopoJSON files often also hold a mesh or outline.
    const topology = raw as unknown as Topology;
    const collections = Object.keys(topology.objects).map((key) => topoFeature(topology, topology.objects[key]) as unknown as { features?: unknown[] });
    features = collections.map((c) => c.features ?? [c]).sort((a, b) => b.length - a.length)[0] ?? [];
  } else if (raw?.type === "FeatureCollection" && Array.isArray(raw.features)) {
    features = raw.features;
  } else if (raw?.type === "Feature") {
    features = [raw];
  } else {
    throw new Error("This file isn't GeoJSON or TopoJSON.");
  }

  const kept = features.flatMap((f) => {
    const g = (f as { geometry?: { type?: string; coordinates?: unknown } }).geometry;
    if (!g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) return [];
    const src = f as { id?: string | number; properties?: Record<string, unknown> };
    const properties: GeoFeature["properties"] = {};
    for (const [key, value] of Object.entries(src.properties ?? {})) {
      if (value === null || ["string", "number", "boolean"].includes(typeof value)) properties[key] = value as string | number | boolean | null;
    }
    const out = {
      type: "Feature",
      ...(src.id !== undefined ? { id: src.id } : {}),
      properties,
      geometry: { type: g.type, coordinates: roundCoords(g.coordinates) },
    } as GeoFeature;
    return [rewind(out)];
  });
  if (!kept.length) throw new Error("This file has no areas (polygons) in it. Point and line files aren't supported yet.");
  return { name, features: kept };
}

function roundCoords(c: unknown): never {
  if (Array.isArray(c) && typeof c[0] === "number") return (c as number[]).map((n) => Math.round(n * PRECISION) / PRECISION) as never;
  return (c as unknown[]).map(roundCoords) as never;
}

/**
 * D3 draws a polygon whose rings run the "wrong" way as the whole globe minus
 * the shape. Many tools write rings the other way, so flip any polygon that
 * covers more than half the sphere.
 */
export function rewind(f: GeoFeature): GeoFeature {
  const fix = (rings: number[][][]) => {
    const area = geoArea({ type: "Polygon", coordinates: rings });
    return area > 2 * Math.PI ? rings.map((r) => [...r].reverse()) : rings;
  };
  const g = f.geometry;
  const geometry =
    g.type === "Polygon" ? { type: "Polygon" as const, coordinates: fix(g.coordinates) } : { type: "MultiPolygon" as const, coordinates: g.coordinates.map(fix) };
  return { ...f, geometry };
}

/** Property names a boundary's features can be matched or named by. "id" is the feature's own id. */
export function featureProperties(boundary: Boundary): string[] {
  const keys = new Set<string>();
  if (boundary.features.some((f) => f.id !== undefined)) keys.add("id");
  for (const f of boundary.features) for (const k of Object.keys(f.properties)) keys.add(k);
  return [...keys];
}

export function featureValue(f: GeoFeature, property: string): string {
  const v = property === "id" ? f.id : f.properties[property];
  return v === undefined || v === null ? "" : String(v);
}

/** Compare keys loosely: case, spaces and leading zeros on numeric codes don't matter. */
export function normalizeKey(value: Cell | string | number | undefined): string {
  if (value === null || value === undefined) return "";
  const s = String(value).trim().toLowerCase().replace(/\s+/g, " ");
  return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, "") : s;
}

/** The property whose values look most like names, for tooltips and labels. */
export function guessNameProperty(boundary: Boundary): string {
  const props = featureProperties(boundary);
  const preferred = props.find((p) => /^(name|namelsad|label|title)$/i.test(p)) ?? props.find((p) => /name/i.test(p));
  if (preferred) return preferred;
  const texty = props.find((p) => boundary.features.some((f) => /[a-z]/i.test(featureValue(f, p))));
  return texty ?? props[0] ?? "";
}

export interface JoinReport {
  matched: number;
  /** Data rows with no area, by their key. */
  unmatchedRows: string[];
  /** Areas with no data row, by name. */
  unmatchedAreas: string[];
}

/** How well a data column lines up with a boundary property. */
export function joinReport(boundary: Boundary, rows: Row[], column: string, property: string, nameProperty: string): JoinReport {
  const keys = new Map(boundary.features.map((f) => [normalizeKey(featureValue(f, property)), f]));
  const rowKeys = new Set<string>();
  const unmatchedRows: string[] = [];
  for (const r of rows) {
    const key = normalizeKey(r[column]);
    if (!key) continue;
    rowKeys.add(key);
    if (!keys.has(key)) unmatchedRows.push(String(r[column]));
  }
  const unmatchedAreas = boundary.features.filter((f) => !rowKeys.has(normalizeKey(featureValue(f, property)))).map((f) => featureValue(f, nameProperty || property));
  return { matched: rowKeys.size - unmatchedRows.length, unmatchedRows, unmatchedAreas };
}

/**
 * Find the data column and feature property that match the most rows. On a
 * tie, prefer a property named like the column ("Ward" and "WARD"), and avoid
 * internal ids (id, OBJECTID, FID), which only line up by accident.
 */
export function bestJoin(boundary: Boundary, columns: string[], rows: Row[]): { column: string; property: string; matched: number } | null {
  const simplify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  let best: { column: string; property: string; matched: number; score: number } | null = null;
  for (const property of featureProperties(boundary)) {
    const keys = new Set(boundary.features.map((f) => normalizeKey(featureValue(f, property))));
    const internal = /^(id|objectid|fid|oid)$/i.test(property);
    for (const column of columns) {
      const matched = new Set(rows.map((r) => normalizeKey(r[column])).filter((k) => k && keys.has(k))).size;
      if (!matched) continue;
      const a = simplify(property);
      const b = simplify(column);
      const named = a === b ? 3 : a && b && (a.includes(b) || b.includes(a)) ? 2 : 0;
      const score = matched * 10 + named - (internal ? 3 : 0);
      if (!best || score > best.score) best = { column, property, matched, score };
    }
  }
  return best && { column: best.column, property: best.property, matched: best.matched };
}

/** Guess latitude and longitude columns by name. */
export function guessLatLon(columns: string[]): { lat: string; lon: string } {
  const lat = columns.find((c) => /^(lat|latitude|y)$/i.test(c.trim())) ?? columns.find((c) => /lat/i.test(c)) ?? "";
  const lon = columns.find((c) => /^(lon|lng|long|longitude|x)$/i.test(c.trim())) ?? columns.find((c) => /lon|lng/i.test(c)) ?? "";
  return { lat, lon };
}

/** Turn any ArcGIS layer link (with or without /query and parameters) into the layer's base URL. */
export function arcgisLayerUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("That isn't a web address.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http and https addresses work.");
  const match = /^(.*\/(?:FeatureServer|MapServer)\/\d+)/i.exec(url.origin + url.pathname);
  if (!match) throw new Error("Use a layer address ending in /FeatureServer/0 or /MapServer/0 (with the layer's number).");
  return match[1];
}

/** The layer's shapes as one GeoJSON download, for servers that block loading from other sites. */
export function arcgisDownloadUrl(input: string): string {
  const params = new URLSearchParams({ where: "1=1", outFields: "*", returnGeometry: "true", outSR: "4326", geometryPrecision: "5", f: "geojson" });
  return `${arcgisLayerUrl(input)}/query?${params}`;
}

/** Thrown when the browser can't reach the server, usually because it doesn't allow other sites to load its data. */
export class ArcgisUnreachableError extends Error {}

type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * Load every shape in an ArcGIS REST layer as a boundary, asking the server
 * for latitude/longitude (outSR=4326). Pages through layers bigger than the
 * server's per-request limit. Falls back to Esri JSON for servers too old to
 * return GeoJSON.
 */
export async function loadArcgisLayer(input: string, fetcher: Fetcher = (u) => fetch(u)): Promise<Boundary> {
  const base = arcgisLayerUrl(input);
  const get = async (url: string) => {
    let response: Awaited<ReturnType<Fetcher>>;
    try {
      response = await fetcher(url);
    } catch {
      throw new ArcgisUnreachableError("The map server didn't answer. It may be down, or it may not let other websites load its shapes.");
    }
    if (!response.ok) throw new Error(`The map server answered with an error (${response.status}).`);
    const body = (await response.json()) as { error?: { message?: string } };
    if (body?.error) throw new Error(`The map server said: ${body.error.message ?? "unknown error"}.`);
    return body as Record<string, unknown>;
  };

  const info = await get(`${base}?f=json`);
  if (info.type && !/feature layer|table/i.test(String(info.type))) throw new Error(`That layer is a ${String(info.type)}, not a set of shapes.`);
  if (info.geometryType && info.geometryType !== "esriGeometryPolygon") throw new Error("That layer holds points or lines, not areas.");
  const name = String(info.name ?? "ArcGIS layer");
  const pageSize = Math.min(Number(info.maxRecordCount) || 1000, 2000);
  const supportsGeoJSON = /geojson/i.test(String(info.supportedQueryFormats ?? "geojson"));

  const features: unknown[] = [];
  for (let offset = 0, page = 0; page < 100; page++, offset += pageSize) {
    const params = new URLSearchParams({
      where: "1=1",
      outFields: "*",
      returnGeometry: "true",
      outSR: "4326",
      geometryPrecision: "5",
      f: supportsGeoJSON ? "geojson" : "json",
    });
    if (info.advancedQueryCapabilities === undefined || (info.advancedQueryCapabilities as { supportsPagination?: boolean }).supportsPagination !== false) {
      params.set("resultOffset", String(offset));
      params.set("resultRecordCount", String(pageSize));
    }
    const body = await get(`${base}/query?${params}`);
    const batch = supportsGeoJSON ? ((body.features as unknown[]) ?? []) : esriToGeoJSON((body.features as EsriFeature[]) ?? []);
    features.push(...batch);
    const more = Boolean(body.exceededTransferLimit ?? (body.properties as { exceededTransferLimit?: boolean } | undefined)?.exceededTransferLimit);
    if (!more || !batch.length || !params.has("resultOffset")) break;
  }
  return loadBoundary({ type: "FeatureCollection", features }, name);
}

interface EsriFeature {
  attributes?: Record<string, unknown>;
  geometry?: { rings?: number[][][] };
}

/** Esri polygons list outer rings clockwise and holes counterclockwise; group them into GeoJSON polygons. */
function esriToGeoJSON(features: EsriFeature[]): unknown[] {
  return features.flatMap((f) => {
    const rings = f.geometry?.rings ?? [];
    const polygons: number[][][][] = [];
    for (const ring of rings) {
      let sum = 0;
      for (let i = 0; i < ring.length - 1; i++) sum += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]);
      if (sum > 0 || !polygons.length) polygons.push([ring]);
      else polygons[polygons.length - 1].push(ring);
    }
    if (!polygons.length) return [];
    return [{ type: "Feature", properties: f.attributes ?? {}, geometry: { type: "MultiPolygon", coordinates: polygons } }];
  });
}
