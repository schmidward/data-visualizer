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

/** Find the data column and feature property that match the most rows. */
export function bestJoin(boundary: Boundary, columns: string[], rows: Row[]): { column: string; property: string; matched: number } | null {
  let best: { column: string; property: string; matched: number } | null = null;
  for (const property of featureProperties(boundary)) {
    const keys = new Set(boundary.features.map((f) => normalizeKey(featureValue(f, property))));
    for (const column of columns) {
      const matched = new Set(rows.map((r) => normalizeKey(r[column])).filter((k) => k && keys.has(k))).size;
      if (matched && (!best || matched > best.matched)) best = { column, property, matched };
    }
  }
  return best;
}

/** Guess latitude and longitude columns by name. */
export function guessLatLon(columns: string[]): { lat: string; lon: string } {
  const lat = columns.find((c) => /^(lat|latitude|y)$/i.test(c.trim())) ?? columns.find((c) => /lat/i.test(c)) ?? "";
  const lon = columns.find((c) => /^(lon|lng|long|longitude|x)$/i.test(c.trim())) ?? columns.find((c) => /lon|lng/i.test(c)) ?? "";
  return { lat, lon };
}
