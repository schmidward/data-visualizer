/**
 * The settings format for a graphic.
 *
 * A graphic is fully described by one GraphicSpec: its data, which columns to
 * use, the words around the chart, and display options. The engine turns a
 * spec plus a width into a finished figure. Nothing else is needed, so a spec
 * can be saved as a JSON file, reopened, and rendered again identically.
 */

/** A single cell value after type conversion. */
export type Cell = string | number | boolean | null;

/** One row of data, keyed by column name. */
export type Row = Record<string, Cell>;

/** bar = horizontal bars · column = vertical bars · line = lines over an x axis of dates, numbers or labels */
export type ChartType = "bar" | "column" | "line" | "map";

/** How numbers are written on axes, labels and tooltips. */
export interface NumberFormat {
  /** "number" = 1,234 · "percent" = 12% (value 12 or 0.12, see percentScale) · "currency" = $1,234 */
  style: "number" | "percent" | "currency";
  /** Digits after the decimal point. */
  decimals: number;
  /** For "percent": whether values are stored as 0-1 fractions (true) or 0-100 (false). */
  percentIsFraction?: boolean;
  /** Text placed before or after every number, e.g. "~" or " pts". */
  prefix?: string;
  suffix?: string;
}

/** Words that appear around the chart, in news style. */
export interface GraphicText {
  /** Small label above the headline, e.g. "Election 2026". */
  topline?: string;
  headline?: string;
  /** One- or two-sentence intro under the headline. */
  description?: string;
  /** Short label directly above the chart, e.g. "Percent of voters". */
  chartLabel?: string;
  notes?: string;
  source?: string;
  /** Web address the source name links to. Only http and https links are used. */
  sourceUrl?: string;
  credit?: string;
  /** Description read by screen readers instead of the chart. */
  altText?: string;
}

/** Options shared by bar and column charts. */
export interface BarsOptions {
  /** With two or more value columns: bars side by side ("grouped") or piled up ("stacked"). */
  mode: "grouped" | "stacked";
  /** "none" keeps the data order. Sorts by the first value column, or the total when stacked. */
  sort: "none" | "descending" | "ascending";
  /**
   * Single-series charts only: bars drawn in a palette color; every other bar is drawn muted.
   * Empty = all bars in the palette's first color.
   */
  highlight: Highlight[];
  /** Print values on the bars (the total, for stacked bars). */
  showValues: boolean;
  /** Categories whose value is hidden even when showValues is on. */
  hideValues: string[];
  /** Fix the axis start; null = 0, or the data minimum if negative. */
  min: number | null;
  /** Fix the axis end; null = fit the data. */
  max: number | null;
}

/** A note pinned to one point on a line. */
export interface Annotation {
  /** The x value exactly as it appears in the category column. */
  x: string;
  /** The value column (series) the note points at. */
  series: string;
  text: string;
}

export interface LineOptions {
  /** Fix the y axis start; null = fit the data (including zero when it's close). */
  min: number | null;
  max: number | null;
  /** Name each line at its right end, or use a key above the chart. */
  labels: "end" | "key";
  /** Draw a dot on every data point. */
  dots: boolean;
  annotations: Annotation[];
}

/** A set of shapes to draw a map on: wards, counties, districts, tracts. */
export interface Boundary {
  /** Display name, e.g. "Missouri counties". */
  name: string;
  /** GeoJSON features (longitude/latitude), stored in the graphic so it is self-contained. */
  features: GeoFeature[];
}

/** A GeoJSON feature with polygon geometry. Other geometry types are ignored. */
export interface GeoFeature {
  type: "Feature";
  id?: string | number;
  properties: Record<string, string | number | boolean | null>;
  geometry: { type: "Polygon"; coordinates: number[][][] } | { type: "MultiPolygon"; coordinates: number[][][][] };
}

export interface MapOptions {
  /**
   * "choropleth" colors each area by the first value column.
   * "outline" draws the areas and highlights chosen ones.
   * "dots" places a dot for each row from latitude and longitude columns.
   */
  kind: "choropleth" | "outline" | "dots";
  boundary: Boundary | null;
  /** Feature property matched against the category column ("id" = the feature's own id). */
  joinProperty: string;
  /** Feature property used as each area's name in tooltips and labels. */
  nameProperty: string;
  /** Choropleth: number of color steps (3-7) and how the breaks are chosen. */
  steps: number;
  breaks: "equal" | "quantile";
  /** Outline: areas drawn in a palette color, by area name. Others are gray. */
  highlight: Highlight[];
  /** Print names on highlighted areas (outline) or next to dots (dots). */
  labels: boolean;
  /** Dots: columns holding latitude and longitude. */
  latColumn: string;
  lonColumn: string;
  /** Dots: column that sizes the dots by area; "" draws every dot the same size. */
  sizeColumn: string;
}

/** One highlighted bar: its label and the palette slot (0 = first color) it is drawn in. */
export interface Highlight {
  label: string;
  color: number;
}

export interface GraphicSpec {
  /** Engine version this graphic was made with. Exports bundle this version. */
  engineVersion: string;
  /** Short, URL-safe name, e.g. "stl-turnout-2026". */
  slug: string;
  type: ChartType;
  text: GraphicText;
  /** Rows exactly as they will be charted and published for download. */
  data: Row[];
  /** Column names in their original order. */
  columns: string[];
  format: NumberFormat;
  /** Name of a palette in the theme. */
  palette: string;
  /** Bar labels, column categories, or the line chart's x values. */
  categoryColumn: string;
  /** One or more columns of numbers. Each becomes a series, colored in palette order. */
  valueColumns: string[];
  bars: BarsOptions;
  line: LineOptions;
  map: MapOptions;
  /** Allow readers to download the data as CSV. */
  dataDownload: boolean;
  /** Show a tooltip with the exact value when readers hover over or tab to a mark. */
  tooltips: boolean;
}

/** Visual settings that are the same for every graphic on a site. */
export interface Theme {
  name: string;
  fonts: { sans: string; serif: string };
  /** Stylesheet that loads the fonts (e.g. a Google Fonts URL). Exports link it and embed it in images. */
  fontStylesheet?: string;
  colors: {
    text: string;
    textMuted: string;
    surface: string;
    grid: string;
    axis: string;
    muted: string;
  };
  palettes: Record<string, Palette>;
}

export interface Palette {
  label: string;
  /** Categorical colors in fixed order. Slot 1 is the default single-series color. */
  colors: string[];
}

export interface RenderOptions {
  width: number;
  theme?: Theme;
}
