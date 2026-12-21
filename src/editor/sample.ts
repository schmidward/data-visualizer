import { geoArea } from "d3";
import { BUILT_IN_BOUNDARIES } from "../boundaries";
import { DEFAULT_MAP, createSpec, parseTable, withData, type ChartType, type GraphicSpec } from "../engine";

export type SampleName = ChartType | "map-outline" | "map-dots";

const counties = BUILT_IN_BOUNDARIES[0];
const EARTH_RADIUS_MILES = 3958.8;

/** Starter graphics for each chart type, built on 2020 Census and decennial census counts. */
const SAMPLES: Record<SampleName, () => GraphicSpec> = {
  bar: () =>
    build(
      `City,Population
Kansas City,508090
St. Louis,301578
Springfield,169176
Columbia,126254
Independence,123011
Lee's Summit,101108
O'Fallon,91826
St. Joseph,72473
St. Charles,70493
Blue Springs,58603`,
      {
        slug: "mo-largest-cities",
        type: "bar",
        text: {
          topline: "Sample graphic",
          headline: "Kansas City has nearly 70% more residents than St. Louis",
          description: "Population of Missouri's 10 largest cities in the 2020 census.",
          source: "U.S. Census Bureau, 2020 Census",
          sourceUrl: "https://data.census.gov",
          credit: "Your Name",
          altText: "Bar chart of the 10 most populous Missouri cities in 2020. Kansas City leads with 508,090 residents, followed by St. Louis with 301,578.",
        },
      },
      (spec) => ({ ...spec, bars: { ...spec.bars, sort: "descending", highlight: [{ label: "Kansas City", color: 0 }, { label: "St. Louis", color: 1 }] } }),
    ),
  column: () =>
    build(
      `Census,St. Louis
1950,856796
1960,750026
1970,622236
1980,452801
1990,396685
2000,348189
2010,319294
2020,301578`,
      {
        slug: "stl-population-decline",
        type: "column",
        text: {
          topline: "Sample graphic",
          headline: "St. Louis has lost nearly two-thirds of its 1950 population",
          description: "Population of the city of St. Louis in each decennial census.",
          source: "U.S. Census Bureau",
          sourceUrl: "https://www.census.gov",
          credit: "Your Name",
          altText: "Column chart of St. Louis city population from 1950 to 2020, falling from 856,796 to 301,578.",
        },
      },
      (spec) => ({ ...spec, bars: { ...spec.bars, highlight: [{ label: "1950", color: 0 }, { label: "2020", color: 1 }] } }),
    ),
  line: () =>
    build(
      `Census,St. Louis city,St. Louis County
1950,856796,406349
1960,750026,703532
1970,622236,951671
1980,452801,973896
1990,396685,993529
2000,348189,1016315
2010,319294,998954
2020,301578,1004125`,
      {
        slug: "stl-city-county-population",
        type: "line",
        text: {
          topline: "Sample graphic",
          headline: "St. Louis County passed the city in population by 1970",
          description: "Population of the city of St. Louis and St. Louis County in each decennial census.",
          source: "U.S. Census Bureau",
          sourceUrl: "https://www.census.gov",
          credit: "Your Name",
          altText: "Line chart from 1950 to 2020. The city of St. Louis falls from 856,796 to 301,578 while St. Louis County grows from 406,349 to about 1 million.",
        },
      },
      (spec) => ({
        ...spec,
        line: { ...spec.line, annotations: [{ x: "1970", series: "St. Louis County", text: "The county passes 950,000 as the city drops to 622,000" }] },
      }),
    ),
  map: () => {
    // Areas computed from the boundary file itself, so the sample needs no outside data.
    const rows = counties.boundary.features.map((f) => `${f.properties.fips},${f.properties.name},${Math.round(geoArea(f as never) * EARTH_RADIUS_MILES ** 2)}`);
    return build(
      `FIPS,County,Square miles\n${rows.join("\n")}`,
      {
        slug: "mo-county-area",
        type: "map",
        text: {
          topline: "Sample graphic",
          headline: "Texas County is Missouri's largest county by area",
          description: "Total area of each Missouri county and the city of St. Louis, in square miles.",
          notes: "Areas are computed from a simplified boundary file and are approximate.",
          source: "U.S. Census Bureau cartographic boundary files",
          sourceUrl: "https://www.census.gov/geographies/mapping-files.html",
          credit: "Your Name",
          altText: "Map of Missouri counties shaded by area. Texas County in south-central Missouri is the largest at about 1,180 square miles.",
        },
      },
      (spec) => ({
        ...spec,
        categoryColumn: "FIPS",
        valueColumns: ["Square miles"],
        map: { ...DEFAULT_MAP, kind: "choropleth", boundary: counties.boundary, joinProperty: counties.joinProperty, nameProperty: counties.nameProperty, labels: false },
      }),
    );
  },
  "map-outline": () =>
    build(
      `County
St. Louis city
St. Louis County
St. Charles County
Jefferson County
Franklin County
Lincoln County
Warren County`,
      {
        slug: "stl-metro-missouri-counties",
        type: "map",
        text: {
          topline: "Sample graphic",
          headline: "St. Louis and six nearby Missouri counties",
          description: "The city of St. Louis is its own county-level area, separate from St. Louis County.",
          source: "U.S. Census Bureau",
          sourceUrl: "https://www.census.gov",
          credit: "Your Name",
          altText: "Map of Missouri counties with the city of St. Louis and St. Louis, St. Charles, Jefferson, Franklin, Lincoln and Warren counties highlighted.",
        },
      },
      (spec) => ({
        ...spec,
        categoryColumn: "County",
        valueColumns: [],
        map: {
          ...DEFAULT_MAP,
          kind: "outline",
          boundary: counties.boundary,
          joinProperty: "name",
          nameProperty: counties.nameProperty,
          highlight: [
            { label: "St. Louis city", color: 1 },
            ...["St. Louis County", "St. Charles County", "Jefferson County", "Franklin County", "Lincoln County", "Warren County"].map((label) => ({ label, color: 0 })),
          ],
          labels: true,
        },
      }),
    ),
  "map-dots": () =>
    build(
      `City,Population,Latitude,Longitude
Kansas City,508090,39.0997,-94.5786
St. Louis,301578,38.6270,-90.1994
Springfield,169176,37.2090,-93.2923
Columbia,126254,38.9517,-92.3341
Independence,123011,39.0911,-94.4155
Lee's Summit,101108,38.9108,-94.3822
O'Fallon,91826,38.8106,-90.6998
St. Joseph,72473,39.7675,-94.8467
St. Charles,70493,38.7881,-90.4974
Blue Springs,58603,39.0169,-94.2816`,
      {
        slug: "mo-largest-cities-map",
        type: "map",
        text: {
          topline: "Sample graphic",
          headline: "Missouri's biggest cities cluster around Kansas City and St. Louis",
          description: "The 10 most populous cities in Missouri in the 2020 census, sized by population.",
          source: "U.S. Census Bureau, 2020 Census",
          sourceUrl: "https://data.census.gov",
          credit: "Your Name",
          altText: "Map of Missouri with circles for the 10 largest cities. Seven are in the Kansas City and St. Louis areas; Springfield, Columbia and St. Joseph are the others.",
        },
      },
      (spec) => ({
        ...spec,
        categoryColumn: "City",
        valueColumns: ["Population"],
        map: {
          ...DEFAULT_MAP,
          kind: "dots",
          boundary: counties.boundary,
          joinProperty: counties.joinProperty,
          nameProperty: counties.nameProperty,
          latColumn: "Latitude",
          lonColumn: "Longitude",
          sizeColumn: "Population",
          labels: true,
        },
      }),
    ),
};

function build(csv: string, partial: Partial<GraphicSpec>, tweak: (spec: GraphicSpec) => GraphicSpec): GraphicSpec {
  const { columns, rows } = parseTable(csv);
  const spec = withData(createSpec(partial), columns, rows);
  const valueColumns = columns.slice(1);
  return tweak({ ...spec, valueColumns });
}

export function starterSpec(name: SampleName): GraphicSpec {
  return SAMPLES[name]();
}
