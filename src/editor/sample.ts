import type { GraphicText } from "../engine";

/** Starter data shown on first open: 2020 Census counts for Missouri's 10 largest cities. */
export const SAMPLE_CSV = `City,Population
Kansas City,508090
St. Louis,301578
Springfield,169176
Columbia,126254
Independence,123011
Lee's Summit,101108
O'Fallon,91826
St. Joseph,72473
St. Charles,70493
Blue Springs,58603`;

export const SAMPLE_TEXT: GraphicText = {
  topline: "Sample graphic",
  headline: "Kansas City has nearly 70% more residents than St. Louis",
  description: "Population of Missouri's 10 largest cities in the 2020 census.",
  source: "U.S. Census Bureau, 2020 Census",
  sourceUrl: "https://data.census.gov",
  credit: "Your Name",
  altText: "Bar chart of the 10 most populous Missouri cities in 2020. Kansas City leads with 508,090 residents, followed by St. Louis with 301,578.",
};
