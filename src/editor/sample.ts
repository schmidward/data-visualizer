import { createSpec, parseTable, withData, type ChartType, type GraphicSpec } from "../engine";

/** Starter graphics for each chart type, built on 2020 Census and decennial census counts. */
const SAMPLES: Record<ChartType, () => GraphicSpec> = {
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
};

function build(csv: string, partial: Partial<GraphicSpec>, tweak: (spec: GraphicSpec) => GraphicSpec): GraphicSpec {
  const { columns, rows } = parseTable(csv);
  const spec = withData(createSpec(partial), columns, rows);
  const valueColumns = columns.slice(1);
  return tweak({ ...spec, valueColumns });
}

export function starterSpec(type: ChartType): GraphicSpec {
  return SAMPLES[type]();
}
