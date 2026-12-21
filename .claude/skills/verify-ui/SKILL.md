---
name: verify-ui
description: How to verify a UI change in ScubaFix in a real browser (Playwright MCP): start the app, load the test photos, check the change, run the regression smoke flows, and take screenshots. Use it for any change to components, templates, styles or interaction, and before opening a PR that touches the UI.
---

# verify-ui (ScubaFix)

## Start the app
```bash
devrun up --name scuba-fix-web --wait 180s --port-env PORT -- ./scripts/dev.sh
devrun url scuba-fix-web          # use this URL
devrun logs scuba-fix-web -n 50   # if it doesn't come up
```
The app is ready when the page shows "Add a photo to get started". The page is server-rendered and then hydrated, so clicks that land before hydration do nothing. After navigating, wait about 2 seconds (or until the console shows "Angular hydrated") before you click. Stop the server with `devrun stop scuba-fix-web` when you're finished (the calling agent owns this).

A fresh worktree runs `npm ci` first and the first compile takes about 20s more, hence `--wait 180s`.

Playwright MCP saves its screenshots and snapshots under its own output directory (`~/.cache/playwright-mcp`), outside the repo. Copy the ones you need from there.

## Test photos (`test-fixtures/`, absolute paths needed for uploads)
| File | Use |
|---|---|
| `blue-water.jpg` | Default. 1600×1067, strong blue cast, red and orange "coral" and a gray card in the top-left. |
| `green-water.png` | Green or murky water, and the PNG path (export stays PNG). |
| `small-blue.jpg` | A second or third image for tray and multi-image flows. |
| `large-12mp.jpg` | Only for export or performance checks. It's slow, so don't use it by default. |

**Loading a photo:** click "Choose photos" (empty state) or "Add images" (the tray's + button). That opens a file chooser: answer it with `browser_file_upload` and the absolute path(s). The MCP accepts only files inside the session's working directory, so use the `test-fixtures/` of **your own worktree**, not the main checkout's. If the upload is refused as "outside allowed roots", that's why. You can also drop files on the page with `browser_drop`, which tests the drag-and-drop path. Several paths load several images.

## Page map (accessible names)
- Empty state: heading "Add a photo to get started", button **Choose photos**.
- Preview: a before/after split view (`.compare`). Two canvases with role `img`: "Original: <file>" (`canvas.original-image`, underneath) and "Corrected: <file>" (`canvas.image`, on top, clipped to the right of the divider). A slider **Compare original and corrected** (0–100, `aria-valuenow`, default 50) is the divider handle: drag it or the image, or use arrows (Shift = 10%) and Home/End. Badges "Original" (left) and "Corrected" (right). An "Analyzing…" overlay shows while processing. `aria-busy` is on `.stage`.
- Controls: radio group "Correction method" (**Classic** / **Fusion**), slider **Strength** (0–100, default 100, double-click resets), slider **Clarity** (0–100, default 0, double-click resets), button **Download full size** (shows "Saving…" while busy).
- Tray (list "Loaded images"): buttons **Edit <file>** (`aria-pressed` on the selected one), **Remove <file>**, **Add images**.
- Notices: `role=status` paragraph (for example "Skipped 1 file that isn't an image."). Errors are `role=alert`.

## Checking that the image was actually corrected
Pixels aren't in the accessibility tree. Use `browser_evaluate` to read the canvas means:
```js
() => { const c = document.querySelector('canvas.image'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let r=0,g=0,b=0,n=d.length/4; for (let i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];}
  return { w: c.width, h: c.height, r: Math.round(r/n), g: Math.round(g/n), b: Math.round(b/n) }; }
```
Reference values for `blue-water.jpg` at default settings (Classic, Strength 100, Clarity 0): the original's mean RGB is about **(33, 99, 133)**, and the corrected canvas about **(124, 136, 66)**. So after correction, mean red should rise by well over 20. At Strength 0 the means should be close to the original. A canvas that is all zeros means the render failed. Small differences from these numbers are fine. A big change in the corrected values, when your change didn't touch processing, is a regression.

## Regression smoke flows (run them all in verify mode, at desktop 1280×800)
1. **Load:** upload `blue-water.jpg`. "Analyzing…" goes away, the canvas renders, and the pixel check shows a correction.
2. **Method:** pick Fusion, wait for the busy spinner to clear, then pick Classic again. Both render with no `role=alert`.
3. **Sliders:** set Strength to 0 and back to 100, and Clarity to 50. The `%` label updates and the render changes. Double-clicking each slider resets it (Strength 100, Clarity 0).
4. **Compare:** focus the **Compare original and corrected** slider and press Home, End and ArrowLeft; `aria-valuenow` follows (0, 100, 99) and the divider moves. Drag on the image (`browser_drag`, or pointer events via `browser_evaluate`) and check the divider follows without the busy spinner (`.busy`) appearing.
5. **Multi-image:** add `small-blue.jpg` and `green-water.png` through Add images. The tray shows 3, clicking **Edit small-blue.jpg** switches the preview, and **Remove** drops one.
6. **Persistence:** set Fusion and Strength 60, then reload and load an image again. The controls come back as Fusion/60 (key `scuba-fix:adjustments`).
7. **Download:** click Download full size. It shows "Saving…", then returns to normal with no `role=alert`.
8. **Mobile:** resize to 390×844 and take a screenshot with an image loaded. The controls are usable and nothing overflows horizontally (`document.documentElement.scrollWidth <= innerWidth`).
9. **Console:** no errors across all of the above. Worker errors show up here.

## Screenshots worth taking
A screenshot of the changed area at desktop, and at mobile if layout changed, with `blue-water.jpg` loaded. For before and after, keep the same image, viewport and settings in both so they compare directly.
