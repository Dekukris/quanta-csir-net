import '../lib/olderBrowsers';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import parserUrl from './parser.worker.ts?worker&url';
import type { RenderEnv } from '../lib/processors/pdfToImages';
import { canvasToJpeg } from './browserCanvas';

/**
 * pdf.js expects a page around it. Inside a worker there is no `document`, so these stand-ins give it
 * OffscreenCanvas for drawing and the worker's own font set. Parsing runs in a second, nested worker.
 */
class WorkerCanvasFactory {
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(width, height);
    return { canvas, context: canvas.getContext('2d', { willReadFrequently: true }) };
  }
  reset(target: { canvas: OffscreenCanvas }, width: number, height: number) {
    target.canvas.width = width;
    target.canvas.height = height;
  }
  destroy(target: { canvas: OffscreenCanvas | null; context: unknown }) {
    if (target.canvas) target.canvas.width = target.canvas.height = 0;
    target.canvas = null;
    target.context = null;
  }
  getNoAlphaContext(canvas: OffscreenCanvas) {
    return canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  }
}

/** SVG filters need a DOM. "none" skips the rare effects that rely on them (transfer functions, for example). */
class NoFilterFactory {
  addFilter = () => 'none';
  addHCMFilter = () => 'none';
  addAlphaFilter = () => 'none';
  addLuminosityFilter = () => 'none';
  addKnockoutFilter = () => 'none';
  addHighlightHCMFilter = () => 'none';
  addSelectionHCMFilter = () => 'none';
  addSelectionFilter = () => 'none';
  createSelectionStyle = () => null;
  destroy() {}
}

/**
 * pdf.js needs `window` to start its own parser, and quietly falls back to a slow single-threaded mode without it. So the
 * parser starts here. Its script is read first and started from memory: in the Android app, a worker started by another
 * worker never gets its file from the app, and never starts (seen in WebView 145).
 */
async function startParser() {
  const answer = await fetch(new URL(parserUrl, self.location.href));
  if (!answer.ok) throw new Error(`The PDF parser answered ${answer.status}`);
  const url = URL.createObjectURL(new Blob([await answer.text()], { type: 'text/javascript' }));
  const port = new Worker(url, { type: 'module' });
  // Without this, a parser that can't start would leave the page waiting for ever. It says hello as soon as it has started.
  const broken = new Promise<never>((_, reject) => {
    const slow = setTimeout(() => reject(new Error('The PDF parser never started')), PATIENCE);
    port.addEventListener('message', () => clearTimeout(slow), { once: true });
    port.addEventListener('error', (event) => reject(new Error(event.message || 'The PDF parser stopped')));
  });
  broken.catch(() => (starting = null)); // the next file gets a new one
  return { broken, worker: new pdfjs.PDFWorker({ port: port as unknown as null /* mistyped upstream */, verbosity: pdfjs.VerbosityLevel.ERRORS }) };
}
/** Far longer than an old phone needs. */
const PATIENCE = 45_000;
let starting: ReturnType<typeof startParser> | null = null;
/** One for every document. If it couldn't start, the next file tries again. */
const parser = () => (starting ??= startParser().catch((error) => {
  starting = null;
  throw error;
}));

export const OPS = pdfjs.OPS as Record<string, number>;

/** `assets` is the absolute URL of the app's pdfjs/ folder. The page passes it in as the worker's name. */
export const createRenderEnv = (assets: string): RenderEnv => ({
  open: async (data, password) => {
    const { worker, broken } = await parser();
    const task = pdfjs.getDocument({
      data,
      password,
      worker,
      ownerDocument: { fonts: (self as unknown as { fonts: FontFaceSet }).fonts } as unknown as HTMLDocument,
      CanvasFactory: WorkerCanvasFactory,
      FilterFactory: NoFilterFactory,
      useWorkerFetch: true,
      cMapUrl: `${assets}cmaps/`,
      standardFontDataUrl: `${assets}standard_fonts/`,
      wasmUrl: `${assets}wasm/`,
      iccUrl: `${assets}iccs/`,
      fontExtraProperties: true, // names and styles, for turning a PDF into a Word file
      verbosity: 0,
    });
    return Promise.race([task.promise, broken]);
  },
  createCanvas: (width, height) => new OffscreenCanvas(width, height),
  toJpeg: canvasToJpeg,
});
