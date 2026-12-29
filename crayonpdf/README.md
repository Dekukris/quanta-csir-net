# CrayonPDF

PDF and image tools that run in the browser. Files are processed on the user's device and never uploaded.

**Status: Phase 2 of 5.** Working now: Merge, Split and Compress PDF, JPG to PDF, PDF to JPG, Resize image, Scan to PDF, Scan to JPG, plus batches, a queue that survives a refresh, and history.

## Run it

Needs Node 22.13 or newer.

```sh
npm install
npm run dev        # development server
npm run build      # type-check, then build to dist/
npm run preview    # serve dist/
```

`dist/` is a static site with relative paths, so it can be hosted anywhere, including a subfolder.

## Test it

```sh
npx playwright install chromium   # once per machine
npm test             # processors, page ranges, colour contrast (Vitest)
npm run test:e2e     # main flows, axe, keyboard, touch targets (Playwright, desktop and phone)
npm run lint
npm run typecheck
```

Playwright reuses a server already running on port 4173, so stop an old `npm run preview` before testing new code.
`npm run fixtures` regenerates the test files and the sample PDF; `locked.pdf` comes from `scripts/make-locked-fixture.py`.

## How it fits together

| Folder | What's there |
|---|---|
| `src/lib/processors/` | The actual PDF and image work. No DOM and no React, so Vitest runs it directly. |
| `src/workers/` | Thin Web Worker wrappers around the processors. |
| `src/lib/queue.ts` | Runs jobs one at a time, saves them to IndexedDB, and resumes them after a refresh or crash. |
| `src/lib/history.ts` | What history keeps: 20 jobs, 7 days, 300 MB of files. |
| `src/lib/jobs.ts` | Starts a worker per job. Cancel terminates the worker. |
| `src/lib/quality.ts` | What Low, Medium, High and Original mean for each kind of output. |
| `src/lib/thumbs.ts` | Page previews, drawn in a separate long-lived worker. |
| `src/tools/` | One screen per tool, loaded on demand. `registry.ts` lists them. |
| `src/components/` | Shared interface pieces. |
| `src/styles/index.css` | Design tokens, glass, liquid buttons, themes, reduced motion. |

**Adding a tool:** write a processor, add its payload type to `JobMap` in `src/lib/types.ts`, map it to a worker in `src/lib/jobs.ts`, add an estimator in `src/lib/processors/estimate.ts`, build a screen, and list it in `src/tools/registry.ts`.

**Changing colours:** `tests/unit/contrast.test.ts` reads the tokens from `index.css` and checks text against every background wash, because axe can't judge text over gradients.

## Known limitations

- Password-protected PDFs are refused with an explanation. Merge and Split also refuse files that open freely but carry editing restrictions. Unlock arrives in Phase 4.
- Merging or splitting flattens fillable forms: values stay visible but can't be edited. Digital signatures stop being valid, as with any edit.
- Bookmarks, layers and links that use named destinations are not carried over. Hidden layers may become visible. Ordinary page-to-page links are kept when both pages are.
- If a PDF shares one resource list between all its pages, a split file can still contain fonts or images from pages that were left out.
- Whole files are held in memory. The limit is 500 MB per file, or 150 MB on devices reporting 4 GB of memory or less.
- PDF to JPG caps very large pages at 64 megapixels and says so. A few rare PDF effects (transfer functions, luminosity-mask curves) are ignored.
- WebP images are converted to 95% JPG, because PDF can't hold WebP. HEIC isn't supported.
- Compression reduces pictures only. A PDF that is mostly text or line art shrinks little, and the app says when a target size can't be reached. CMYK, 1-bit, indexed-colour and JPEG 2000 pictures are left as they are.
- Size estimates come from a small sample, so files with very mixed pages can differ noticeably.
- Page detection works best with light paper on a darker surface. Otherwise the whole photo is used and the corners can be set by hand. Curled pages aren't flattened.
- Camera photos use the video stream's resolution, which is lower than a phone's still camera. Choosing photos keeps full resolution.
- An interrupted job starts again from the beginning. A job that stops the app twice is set aside.
- WebP can't be saved in Safari; the app suggests JPG or PNG.
- Tested in Chromium only. Safari needs 16.4 or newer for `OffscreenCanvas`.
