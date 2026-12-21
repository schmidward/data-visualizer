// Builds the boundary files that ship with the editor from public-domain
// U.S. Census Bureau cartographic boundaries, as packaged by us-atlas (ISC).
// Run: node scripts/build-boundaries.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { feature } from "topojson-client";

const round = (n) => Math.round(n * 1e4) / 1e4;
const roundCoords = (c) => (typeof c[0] === "number" ? c.map(round) : c.map(roundCoords));

const counties = JSON.parse(readFileSync(new URL("../node_modules/us-atlas/counties-10m.json", import.meta.url)));
const all = feature(counties, counties.objects.counties);
const missouri = all.features
  .filter((f) => String(f.id).startsWith("29"))
  .map((f) => ({
    type: "Feature",
    id: String(f.id),
    properties: { fips: String(f.id), name: f.id === "29510" ? "St. Louis city" : `${f.properties.name} County` },
    geometry: { type: f.geometry.type, coordinates: roundCoords(f.geometry.coordinates) },
  }))
  .sort((a, b) => a.properties.name.localeCompare(b.properties.name));

writeFileSync(
  new URL("../src/boundaries/missouri-counties.json", import.meta.url),
  JSON.stringify({ type: "FeatureCollection", features: missouri }),
);
console.log(`Missouri counties: ${missouri.length}`);
