# Settings format

A graphic is one JSON object, a `GraphicSpec` (defined in `src/engine/types.ts`). The editor's **Save** button writes it to a `.json` file and **Open** reads it back.

```json
{
  "engineVersion": "0.4.0",
  "slug": "mo-largest-cities",
  "type": "bar",
  "text": {
    "topline": "Sample graphic",
    "headline": "Kansas City has nearly 70% more residents than St. Louis",
    "description": "Population of Missouri's 10 largest cities in the 2020 census.",
    "chartLabel": "Residents",
    "notes": "Optional note.",
    "source": "U.S. Census Bureau, 2020 Census",
    "sourceUrl": "https://data.census.gov",
    "credit": "Your Name",
    "altText": "Description for screen readers."
  },
  "columns": ["City", "Population"],
  "data": [
    { "City": "Kansas City", "Population": 508090 },
    { "City": "St. Louis", "Population": 301578 }
  ],
  "format": { "style": "number", "decimals": 0 },
  "palette": "harbor",
  "categoryColumn": "City",
  "valueColumns": ["Population"],
  "bars": {
    "mode": "grouped",
    "sort": "descending",
    "highlight": [{ "label": "Kansas City", "color": 0 }, { "label": "St. Louis", "color": 1 }],
    "showValues": true,
    "hideValues": [],
    "min": null,
    "max": null
  },
  "line": {
    "labels": "end",
    "dots": false,
    "annotations": [],
    "min": null,
    "max": null
  },
  "dataDownload": true,
  "tooltips": true
}
```

## Fields

| Field | Meaning |
| --- | --- |
| `engineVersion` | Engine version the graphic was made with. Exports bundle this version so later engine changes never alter a published graphic. |
| `slug` | Short URL-safe name. Used for file names. |
| `type` | `"bar"` (horizontal bars), `"column"` (vertical columns) or `"line"`. |
| `text` | Words around the chart. Every field is optional; empty ones are left out. Straight quotes become curly quotes when rendered. |
| `text.sourceUrl` | Optional web address. The source name becomes a link that opens in a new tab. Only `http` and `https` addresses are used; a bare `example.com` gets `https://` added. |
| `columns`, `data` | The table, after type conversion: numbers, `true`/`false`, text, or `null` for blanks. Codes with leading zeros (ZIP, FIPS) stay text. |
| `format.style` | `"number"` (1,234), `"percent"` (12%) or `"currency"` ($1,234). |
| `format.decimals` | Digits after the decimal point on labels and tooltips. Axis ticks drop decimals they don't need. |
| `format.percentIsFraction` | For percents: `true` if values are stored as 0.12 rather than 12. |
| `format.prefix`, `format.suffix` | Extra text before or after every number. |
| `palette` | Palette name from the theme: `harbor`, `ember` or `confluence`. |
| `categoryColumn` | The column of bar labels, column categories, or the line chart's x values. For lines, x values can be years (`1950`), ISO dates (`2024-03` or `2024-03-15`), US dates (`3/15/2024`) or plain text; dates print in AP style. |
| `valueColumns` | One or more columns of numbers. Each one is a series and takes the next palette color in order, so a series keeps its color when others are turned off. With two or more, the chart gets a color key. |
| `bars.mode` | For bar and column charts with two or more series: `"grouped"` (side by side) or `"stacked"`. Stacks put negative values below zero and label the total. |
| `bars.sort` | `"none"` (data order), `"descending"` or `"ascending"`. Sorts by the first series, or by the total when stacked. |
| `bars.highlight` | For single-series bar and column charts: bars to color, each with its palette slot (`0` = first color). Different bars can use different colors. Other bars turn gray. Empty means every bar uses the first color. |
| `bars.showValues` | Print each value at the end of its bar (the total for stacks). Column values only show when they fit. |
| `bars.hideValues` | Labels of bars whose value is hidden while `showValues` is on. |
| `bars.min`, `bars.max` | Fix the axis range; `null` fits the data (always including zero). |
| `line.labels` | `"end"` names each line at its last point; `"key"` uses a color key above the chart. Narrow screens switch to a key if end labels don't fit. |
| `line.dots` | Mark every data point. |
| `line.annotations` | Notes pinned to a point: `{ "x": "1970", "series": "St. Louis County", "text": "…" }`. The note sits on whichever side of the point stays clear of the lines. |
| `line.min`, `line.max` | Fix the y range; `null` fits the data, including zero when the data comes near it. |
| `tooltips` | Show a tooltip with the exact value when readers hover over or tab to a bar, column or point on a line. Files without this field get `true`. |
| `dataDownload` | Add a "Get the data" CSV link under the chart. |

## Older files

**Open** upgrades files from earlier engines automatically: 0.1 highlight lists become `{label, color}` entries, 0.2 `chatter` and `kicker` become `description` and `topline`, and 0.3 `bar.labelColumn` / `bar.valueColumn` become `categoryColumn` / `valueColumns` with the rest moving to `bars`.

## Versioning rules

- New optional fields and new chart types bump the **minor** version (0.1 → 0.2). Old files still open.
- Changes that would draw an existing graphic differently bump the **major** version, and the old engine stays available for graphics made with it.
