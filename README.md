# ScubaFix

Restore natural colors to underwater photos, entirely in the browser — nothing is uploaded.

**Try it: <https://exterkamp.github.io/scuba-fix/>**

Water absorbs red light first, so underwater photos come out blue-green. It's an
Angular 19 app; all image math runs in web workers. Two correction methods:

- **Classic**: estimates how much red was lost, hue-shifts it back in, and
  stretches each color channel's histogram. Fast; usually best in clear blue water.
- **Fusion**: Ancuti et al., *Color Balance and Fusion for Underwater Image
  Enhancement* (IEEE TIP 2018). Red-channel compensation + Gray World, then a
  multi-scale fusion of a gamma-corrected and a sharpened version. Slower, often
  better for deep, green or murky water. Deviations from the paper (partial Gray
  World, a percentile stretch, plain unsharp masking) are documented in
  `fusion.ts`.

## Features

- Add photos by picking, dragging anywhere onto the page, or pasting.
- Load several photos at once and switch between them in the tray.
- **Method** (Classic / Fusion), **Strength** (0–100%) and **Clarity** (local
  contrast via CLAHE) with a live preview. Double-click a slider to reset it;
  settings are remembered.
- **Before/after split view**: the original shows left of a divider and the
  corrected image right of it. Drag the divider (or anywhere on the image) with a
  mouse, pen or finger, or focus it and use the arrow keys (Shift for 10% steps)
  and Home/End.
- **Levels**: a histogram of the corrected image (Luminance, an RGB overlay, or
  Red, Green or Blue alone) with Photoshop-style black, gray (gamma) and white
  input handles. The Red, Green and Blue views adjust that channel; Luminance and
  RGB adjust a master curve applied after them. Each photo keeps its own levels
  while the page is open; they aren't saved. Double-click a handle to reset it.
- **Download full size**: re-renders at full resolution in a worker. JPEG/WebP
  input stays lossy, PNG stays PNG. EXIF orientation is respected.

## Code layout

| Path | What |
|---|---|
| `src/app/processing/color-correction.ts` | Classic algorithm (`computeColorMatrix`, `scaleMatrix`, `applyColorMatrix`) |
| `src/app/processing/fusion.ts` | Ancuti color balance + fusion |
| `src/app/processing/clahe.ts` | Clarity (CLAHE on luminance) |
| `src/app/processing/image-ops.ts` | Blur and Laplacian-pyramid primitives |
| `src/app/processing/levels.ts` | Levels lookup tables and the 256-bin histograms |
| `src/app/processing/pipeline.ts` | Method → strength → clarity → levels, for previews and full-size export |
| `src/app/processing/processing-engine.ts`, `*.worker.ts` | Worker request handling |
| `src/app/processing/image-processor.service.ts` | Promise API over two workers (preview + export), with main-thread fallback |
| `src/app/image-library.service.ts` | Loaded images + selection (signals) |
| `src/app/image-preview/` | Canvas preview with before/after split, sliders, download |
| `src/app/levels-panel/` | Levels histogram (SVG) and black/gray/white handles |
| `src/app/image-tray/` | Thumbnail strip + file picker |

The preview is processed at up to 1600px on the long edge and the expensive
per-method step is cached, so slider changes are fast; downloads always
re-process the full-resolution file (a 12 MP Fusion export takes several
seconds). Clarity uses a fixed 8x8 tile grid and Fusion scales its filters with
the image, so the preview matches the export.

## Development

Needs Node 18.19+ (`nvm use 22`).

```bash
npm run dev     # ng serve on 0.0.0.0, port from $PORT (default 4200)
npm test -- --watch=false --browsers=ChromeHeadless
```

With devrun: `devrun up --name scuba-fix-web --wait 180s --port-env PORT -- ./scripts/dev.sh`.

## Deploying to GitHub Pages

Every push to `main` deploys automatically. The
[Deploy to GitHub Pages](.github/workflows/deploy.yml) workflow installs with
`npm ci`, runs the unit tests, builds for production (base href `/scuba-fix/`),
and publishes `dist/scuba-fix/browser` to <https://exterkamp.github.io/scuba-fix/>.
If the tests or the build fail, nothing is deployed and the site stays on the
last good version. To redeploy without a new commit, run the workflow by hand
from the Actions tab.

`dist/` is build output and isn't committed.
