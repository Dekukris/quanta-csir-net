import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import parserUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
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

// pdf.js needs `window` to start its own parser, and quietly falls back to a slow single-threaded mode
// without it. Starting the parser here avoids that.
const parser = new pdfjs.PDFWorker({
  port: new Worker(new URL(parserUrl, self.location.href), { type: 'module' }) as unknown as null, // mistyped upstream
  verbosity: pdfjs.VerbosityLevel.ERRORS,
});

export const OPS = pdfjs.OPS as Record<string, number>;

/** `assets` is the absolute URL of the app's pdfjs/ folder. The page passes it in as the worker's name. */
export const createRenderEnv = (assets: string): RenderEnv => ({
  open: (data, password) =>
    pdfjs.getDocument({
      data,
      password,
      worker: parser,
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
    }).promise,
  createCanvas: (width, height) => new OffscreenCanvas(width, height),
  toJpeg: canvasToJpeg,
});
