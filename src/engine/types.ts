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

export type ChartType = "bar";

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

export interface BarOptions {
  /** Column holding each bar's label. */
  labelColumn: string;
  /** Column holding each bar's value. */
  valueColumn: string;
  /** "none" keeps the data order. */
  sort: "none" | "descending" | "ascending";
  /**
   * Bars drawn in a palette color; every other bar is drawn muted.
   * Empty = all bars in the palette's first color.
   */
  highlight: Highlight[];
  /** Show the value at the end of each bar. */
  showValues: boolean;
  /** Labels of bars whose value is hidden even when showValues is on. */
  hideValues: string[];
  /** Fix the axis start; null = 0 or the data minimum if negative. */
  min: number | null;
  /** Fix the axis end; null = fit the data. */
  max: number | null;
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
  bar: BarOptions;
  /** Allow readers to download the data as CSV. */
  dataDownload: boolean;
  /** Show a tooltip with the exact value when readers hover over or tab to a mark. */
  tooltips: boolean;
}

/** Visual settings that are the same for every graphic on a site. */
export interface Theme {
  name: string;
  fonts: { sans: string; serif: string };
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
