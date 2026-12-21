import type { Boundary, GeoFeature } from "../engine";
import missouriCounties from "./missouri-counties.json";

/**
 * Boundaries that ship with the editor. All come from public-domain U.S. Census
 * Bureau cartographic boundary files; see scripts/build-boundaries.mjs.
 */
export const BUILT_IN_BOUNDARIES: { id: string; boundary: Boundary; joinProperty: string; nameProperty: string }[] = [
  {
    id: "missouri-counties",
    boundary: { name: "Missouri counties", features: missouriCounties.features as GeoFeature[] },
    joinProperty: "fips",
    nameProperty: "name",
  },
];
