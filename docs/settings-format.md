# Settings format

A graphic is one JSON object, a `GraphicSpec` (defined in `src/engine/types.ts`). The editor's **Save** button writes it to a `.json` file and **Open** reads it back.

```json
{
  "engineVersion": "0.3.0",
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
  "bar": {
    "labelColumn": "City",
    "valueColumn": "Population",
    "sort": "descending",
    "highlight": [{ "label": "Kansas City", "color": 0 }, { "label": "St. Louis", "color": 1 }],
    "showValues": true,
    "hideValues": [],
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
| `type` | Chart type. Phase 1 supports `"bar"`. |
| `text` | Words around the chart. Every field is optional; empty ones are left out. Straight quotes become curly quotes when rendered. |
| `text.sourceUrl` | Optional web address. The source name becomes a link that opens in a new tab. Only `http` and `https` addresses are used; a bare `example.com` gets `https://` added. |
| `columns`, `data` | The table, after type conversion: numbers, `true`/`false`, text, or `null` for blanks. Codes with leading zeros (ZIP, FIPS) stay text. |
| `format.style` | `"number"` (1,234), `"percent"` (12%) or `"currency"` ($1,234). |
| `format.decimals` | Digits after the decimal point on labels and tooltips. Axis ticks drop decimals they don't need. |
| `format.percentIsFraction` | For percents: `true` if values are stored as 0.12 rather than 12. |
| `format.prefix`, `format.suffix` | Extra text before or after every number. |
| `palette` | Palette name from the theme: `harbor`, `ember` or `confluence`. |
| `bar.labelColumn`, `bar.valueColumn` | Which columns hold bar labels and values. |
| `bar.sort` | `"none"` (data order), `"descending"` or `"ascending"`. |
| `bar.highlight` | Bars to color, each with its palette slot (`0` = first color). Different bars can use different colors. Other bars turn gray. Empty means every bar uses the first color. Files from engine 0.1, which stored a plain list of labels, are upgraded automatically. |
| `bar.showValues` | Print each value at the end of its bar. |
| `bar.hideValues` | Labels of bars whose value is hidden while `showValues` is on, for showing values on only some bars. |
| `bar.min`, `bar.max` | Fix the axis range; `null` fits the data (always including zero). |
| `tooltips` | Show a tooltip with the exact value when readers hover over or tab to a bar. Files without this field get `true`. |
| `dataDownload` | Add a "Get the data" CSV link under the chart. |

## Versioning rules

- New optional fields and new chart types bump the **minor** version (0.1 → 0.2). Old files still open.
- Changes that would draw an existing graphic differently bump the **major** version, and the old engine stays available for graphics made with it.
