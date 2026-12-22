# Data Visualizer

A browser-based tool for making responsive, embeddable SVG charts and maps in news style. Paste your data, pick a chart, adjust it with a live preview at phone, tablet and desktop widths, and export.

There is no server to run, no sign-in, and no cloud account to configure.

> **Status:** Phases 1–4 done. Bar, column and line charts and static maps, with export to an embeddable folder (auto-sizing iframe), PNG (article and social sizes) and SVG. Live at https://schmidward.github.io/data-visualizer/. See [docs/publishing.md](docs/publishing.md) for hosting and embedding.

## How it works

- **One shared engine** (`src/engine`) draws every graphic. It takes data, settings and a width, and returns a finished figure: headline, description, chart, notes, source, credit and a "Get the data" link.
- **A graphic is a settings file**, not a copy of chart code. Save it as JSON, reopen it later, and it renders the same way. See [docs/settings-format.md](docs/settings-format.md).
- **Each graphic records the engine version** it was made with, so engine updates never change a graphic that's already published.
- **The editor** (`src/editor`) is a web page that builds the settings file for you.

## Getting started

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm run dev        # editor at http://localhost:5173, gallery at /gallery.html
npm test           # unit tests
npm run build      # static site in dist/, ready for any static host
```

## Project layout

```
src/engine/          the chart engine (no editor code)
  types.ts           the settings format
  data.ts            CSV/TSV parsing and type conversion
  format.ts          AP-style numbers and dates
  theme.ts           fonts, colors, palettes (swap these for your own look)
  charts/bar.ts      horizontal bar chart (single, grouped, stacked)
  charts/column.ts   vertical column chart (single, grouped, stacked)
  charts/line.ts     line chart with dates, end labels and notes
  charts/map.ts      static maps: colored areas, highlighted areas, dots
  charts/shared.ts   sorting, stacking and bar shapes
  geo.ts             loading GeoJSON/TopoJSON boundaries and matching them to data
  xvalues.ts         reading x values (years, dates, labels) for lines
  components/        frame, axes, color key, tooltip, text measurement
src/boundaries/      built-in boundary files (public-domain Census data)
src/editor/          the editor, export tools, and a gallery page for checking designs
src/embed/           the script inside every exported graphic (engine + auto-height)
scripts/             rebuilds the built-in boundary files
test/                unit tests
docs/                settings format and design notes
```

## Customizing the look

Everything site-specific is in `src/engine/theme.ts`: fonts, text and grid colors, and the color palettes. A fork can change that one file without touching chart code. The default fonts are [Source Sans 3](https://fonts.google.com/specimen/Source+Sans+3) and [Source Serif 4](https://fonts.google.com/specimen/Source+Serif+4) (SIL Open Font License).

The default palettes were checked with a color-vision-deficiency validator: neighboring colors stay distinguishable for the common forms of color blindness.

## Credits

Inspired by the workflow of NPR's [dailygraphics](https://github.com/nprapps/dailygraphics) rigs, which showed how useful a template-driven newsroom graphics tool can be. This project shares no code with them. It is written from scratch with its own architecture and design.

Third-party libraries and their licenses are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## License

[MIT](LICENSE)
