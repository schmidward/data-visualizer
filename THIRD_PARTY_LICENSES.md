# Third-party licenses

Runtime dependencies shipped in the editor and in exported graphics:

| Package | License | Link |
| --- | --- | --- |
| d3 (and its d3-* modules) | ISC | https://github.com/d3/d3/blob/main/LICENSE |
| fflate (editor only, builds the .zip) | MIT | https://github.com/101arrowz/fflate/blob/master/LICENSE |
| topojson-client | ISC | https://github.com/topojson/topojson-client/blob/master/LICENSE |

Map data:

| Data | Source | License |
| --- | --- | --- |
| `src/boundaries/missouri-counties.json` | U.S. Census Bureau cartographic boundary files, via the us-atlas package (dev-only, ISC); built by `scripts/build-boundaries.mjs` | Public domain (U.S. government work) |

Fonts loaded from Google Fonts by default:

| Font | License |
| --- | --- |
| Source Sans 3 | SIL Open Font License 1.1 |
| Source Serif 4 | SIL Open Font License 1.1 |

Development-only tools (TypeScript, Vite, Vitest, jsdom, us-atlas) are not shipped and keep their own licenses.
