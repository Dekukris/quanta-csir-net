# CrayonPDF

PDF and image tools that run in the browser. Files are processed on the user's device and never uploaded, except by the two Office converters and Unlock PDF, which use the small server in `server/`.

**Status: all five phases are done.** Working now: Edit PDF, Unlock PDF, Office to PDF, PDF to Office, Merge, Split and Compress PDF, JPG to PDF, PDF to JPG, Resize image, Scan to PDF, Scan to JPG, plus batches, a queue that survives a refresh, and history. The app can be installed and works offline.

## Run it

### Everything, with Docker

```sh
docker compose up --build      # then open http://localhost:8080
```

One container serves the app, converts Office files and unlocks PDFs. The first build takes a few minutes; the image is about 1.2 GB, mostly LibreOffice and fonts.

### For development

Needs Node 22.18 or newer. The Office converters and Unlock PDF also need `libreoffice` and `qpdf` installed, or the Docker container running on port 8080.

```sh
npm install
npm run dev        # development server
npm run server     # conversion server on port 8080, in a second terminal
npm run build      # type-check, then build to dist/
npm run preview    # serve dist/
```

`dist/` is a static site with relative paths, so it can be hosted anywhere, including a subfolder. The Office converters and Unlock PDF then need a server too: see [Conversion server](#conversion-server).

## Test it

```sh
npx playwright install chromium   # once per machine
npm test             # processors, queue, server, colour contrast (Vitest)
npm run test:e2e     # main flows, axe, keyboard, touch targets (Playwright, desktop and phone)
npm run lint
npm run typecheck
```

Playwright reuses anything already running on ports 4173 (app) and 4174 (conversion server), so stop old ones before testing new code. Tests of real conversions need LibreOffice and qpdf; the Vitest ones are skipped without them, the Playwright ones fail.
`npm run fixtures` regenerates the test files and the sample PDF; `locked.pdf` comes from `scripts/make-locked-fixture.py`, and the Office files from `scripts/make-office-fixtures.py`.

## How it fits together

| Folder | What's there |
|---|---|
| `src/lib/processors/` | The actual PDF and image work. No DOM and no React, so Vitest runs it directly. |
| `src/workers/` | Thin Web Worker wrappers around the processors. |
| `src/lib/edit.ts` | What can be placed on a page, and the geometry shared by the screen and the saved file. |
| `src/components/edit/` | The Edit PDF screen. |
| `src/lib/pwa.ts` | Offline use, installing, and switching to a new version. The service worker itself is set up in `vite.config.ts`. |
| `src/lib/notify.ts` | The pop-up when a job finishes, and browser notifications. |
| `src/lib/config.ts` | Settings read from `config.json` while the app runs. |
| `src/lib/serverJobs.ts` | Runs a job on the conversion server: sends, waits, fetches, and carries on after a refresh, a lost connection or a server restart. |
| `server/` | The conversion server. |
| `src/lib/queue.ts` | Runs jobs one at a time on the device, and server jobs in a lane of their own. Saves them to IndexedDB, and resumes them after a refresh or crash. |
| `src/lib/history.ts` | What history keeps: 20 jobs, 7 days, 300 MB of files. |
| `src/lib/jobs.ts` | Starts a worker per job. Cancel terminates the worker. |
| `src/lib/quality.ts` | What Low, Medium, High and Original mean for each kind of output. |
| `src/lib/thumbs.ts` | Page previews, drawn in a separate long-lived worker. |
| `src/tools/` | One screen per tool, loaded on demand. `registry.ts` lists them. |
| `src/components/` | Shared interface pieces. |
| `src/styles/index.css` | Design tokens, glass, liquid buttons, themes, reduced motion. |

**Adding a tool:** write a processor, add its payload type to `JobMap` in `src/lib/types.ts`, map it to a worker in `src/lib/jobs.ts`, add an estimator in `src/lib/processors/estimate.ts`, build a screen, and list it in `src/tools/registry.ts`.

**Changing colours:** `tests/unit/contrast.test.ts` reads the tokens from `index.css` and checks text against every background wash, because axe can't judge text over gradients.

## Conversion server

Fastify, with LibreOffice for conversions and qpdf to check and repair PDFs first.

**What happens to a file.** It's stored under a random id that the browser picks, which is also the only key to it. The file's name is never sent. The original is deleted once it's converted, the result as soon as the browser has it, and anything left is deleted within an hour of the upload. Under Docker, files are only ever in memory. Logs hold the type, time taken and outcome of each job, never ids or names.

**Safety.** Uploaded documents are untrusted, so each one is converted in its own process and profile with a time limit, macros off, and links to files and websites blocked. The container runs as an ordinary user with a read-only disk, no privileges, and memory and process limits.

| Setting | Default | |
|---|---|---|
| `PORT` | 8080 | Under Docker Compose, the port on your machine. |
| `MAX_UPLOAD_MB` | 100 | Largest file. |
| `MAX_STORAGE_MB` | 1024 | All files together. When full, browsers wait their turn. Keep it below the `/data` size in `docker-compose.yml`. |
| `CONCURRENCY` | 2 | Conversions at the same time. |
| `TIMEOUT_SECONDS` | 180 | Longest conversion. |
| `RATE_LIMIT` | 60 | New jobs per address per minute. |
| `TRUST_PROXY` | false | Set to `true` behind a reverse proxy, and only then. |
| `FEEDBACK_DIR` | none (`/feedback` in Docker) | Where feedback is kept. Without it, feedback is refused. |
| `CONFIG_FILE` | none (`public/config.json` with Docker Compose) | Served as `/config.json`. |
| `ALLOWED_ORIGINS` | none | Other sites that may use the server, comma-separated. |

**Going live.** Put a reverse proxy with HTTPS in front: browsers only allow the camera, and some other features the app needs, on HTTPS or localhost. Let it pass uploads of `MAX_UPLOAD_MB`. There are no user accounts, so anyone who can reach the server can use it.

**App and server on different addresses.** Build the app with `VITE_SERVER_URL=https://convert.example.com/api/ npm run build`, and start the server with `ALLOWED_ORIGINS=https://app.example.com`.

**Passwords.** Unlock PDF sends the password in a request header (`X-PDF-Password`), so it stays out of addresses and access logs. The server keeps it in memory until the job ends and hands it to qpdf on standard input. Don't set your reverse proxy to log request headers, and don't offer this tool without HTTPS.

## Changing things without a release

Edit `config.json` on the web server (`public/config.json` with Docker Compose). Open apps pick it up within 15 minutes. Anything missing or misspelled falls back to normal.

```json
{
  "maintenance": "Office conversions are off until 5 pm.",
  "pausedTools": ["office-to-pdf", "pdf-to-office"],
  "flags": { "feedback": true, "notifications": true }
}
```

To keep it somewhere else, build with `VITE_CONFIG_URL=https://example.com/crayon.json`.

## Releasing

1. Raise the version in `package.json` and `server/package.json`, and add it to the top of `CHANGELOG.md`. A test checks that they match. The changelog is what people see under What's new.
2. Build and deploy. Open apps offer the new version once nothing is running, and switch when the person says so.

Serve `index.html`, `sw.js` and `config.json` without long-term caching, or updates arrive late. The Docker image does this already.

## Reading feedback

Each message is a small JSON file, with its screenshot next to it. With Docker Compose they're in the `feedback` volume, which outlives the container:

```sh
docker compose cp crayonpdf:/feedback ./feedback
```

There is a limit of 5 messages per address per minute, and 2,000 files. Nothing is deleted automatically, so clear out old ones.

## Known limitations

- Notifications only arrive while the app is open in some tab or window. On iPhone and iPad they need the app to be installed first.
- The first visit downloads about 6 MB in the background so that every tool works offline.
- Edit PDF adds to pages. It can't change or erase what's already on them, and a filled box only covers: the text underneath stays in the file.
- Text you add is set in Helvetica. Letters it lacks, such as Hindi, are saved as a sharp picture that can't be searched or copied.
- Saving an edited PDF makes the additions permanent. To change them later, carry on from the draft rather than the saved file. One draft is kept, for up to 7 days, in the browser it was made in.
- Drawing on a page with fillable fields flattens the whole form. Removing a page also flattens forms and drops bookmarks, because the rest is copied into a new file to leave nothing of the removed page behind. Turning and moving pages keeps both.
- A signature is a drawing or picture on the page, not a certified digital signature.
- Unlock PDF needs the server and a password that opens the file. A PDF that opens freely but restricts editing needs its owner's password. Files locked with a certificate instead of a password aren't supported.
- If the page is refreshed before a locked file reaches the server, the password has to be typed again, because it's never saved.
- PDF to Office is best effort. Text can be edited but arrives in separate text boxes, layouts can shift, and scanned pages stay pictures (there's no text recognition).
- Office to PDF can look different when a document uses fonts the server doesn't have. Free lookalikes stand in for Calibri, Cambria, Arial and Times New Roman.
- Office conversions show no size estimate beforehand, because that would mean converting the file first.
- Pictures an Office file only links to, rather than contains, are left out.
- A server restart loses the jobs on it. Browsers notice and send their files again.

- Password-protected PDFs are refused with an explanation. Merge and Split also refuse files that open freely but carry editing restrictions. Unlock PDF removes the password first.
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
