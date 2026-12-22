# Hosting and embedding graphics

The editor's **5. Export** section makes everything you need. This guide covers where to put it and how to get it into a story.

## What the embed folder holds

**Download embed folder** saves a `.zip`. Unzip it and you get one folder named after the graphic's file name (slug):

| File | What it's for |
| --- | --- |
| `index.html` | The graphic itself. It contains the data, the settings and a frozen copy of the chart engine, so it never changes when the editor is updated. |
| `fallback.png` | Shown for a moment while the graphic loads, and to readers whose browsers don't run scripts. |
| `data.csv` | The data, for readers who want to check or reuse it. |
| `<slug>.json` | The settings file. Open it in the editor to change the graphic later. |
| `<slug>.svg` | A vector copy for print or Illustrator. |
| `EMBED.txt` | The embed code. |

Everything in the folder is public once uploaded, including the data. That's on purpose: readers can get the data to check or remake the graphic.

## Hosting with GitHub Pages (free)

Do this once:

1. On GitHub, create a new **public** repository named `graphics`.
2. In that repository, go to **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick **main** and **/ (root)**, and save.

For each graphic:

1. Open the `graphics` repository and choose **Add file → Upload files**.
2. Drag the unzipped folder (the folder itself, not just the files inside it) onto the page, then click **Commit changes**.
3. After a minute or two, the graphic is live at `https://<your-username>.github.io/graphics/<slug>/`.

Put that address in the editor's **Where the folder will live** box *before* you export, and the embed code will already point at it. If you forget, replace `PASTE-THE-FOLDER-ADDRESS-HERE` in the embed code by hand.

Any other static host works the same way (Netlify, Cloudflare Pages, your own server): upload the folder, then use its address.

## Embedding

Paste the embed code from the editor (or `EMBED.txt`) where the graphic should appear:

- **WordPress:** add a **Custom HTML** block and paste the code.
- **Other CMSs:** use the raw HTML or embed option.

The code is an iframe plus a tiny script. The graphic tells the page its height whenever it redraws, and the script sizes the iframe to fit, so the graphic never has a scroll bar or a gap below it, on phones or desktops.

If a CMS strips scripts, the iframe still works. It keeps a fixed starting height that fits a typical article column, so very narrow screens may show a small scroll area.

## Updating a published graphic

1. Open the graphic's `.json` file in the editor (**Open…**).
2. Make your changes and export again.
3. Upload the new folder to the same place, replacing the old files.

The embed code doesn't change, so stories already using it show the update. Graphics you don't re-export keep their frozen engine and look exactly as they did.

## Images for social media and print

- **PNG at preview width:** the graphic at the editor's current preview width, at double resolution.
- **Social PNG, 4:5** (1080 × 1350) and **Social PNG, square** (1080 × 1080): the graphic centered on a white canvas, sized for social posts.
- **SVG:** vector artwork for print or further editing. Install Source Sans 3 and Source Serif 4 (free from Google Fonts) to see the exact fonts.

Images leave out the interactive parts (tooltips and the "Get the data" link).
