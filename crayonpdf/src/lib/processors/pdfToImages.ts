import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { errors, toAppError } from '../errors';
import { baseName, padIndex } from '../format';
import { parseRanges, rangeToIndices } from '../pageRange';
import type { JobMap, JobResult, OnProgress } from '../types';
import { safeScale } from './codec';
import { leaveOut, type Show } from './textRuns';
import { setJpegDpi } from './imageInfo';
import { sample } from './sample';

/** The browser worker and the test runner each supply their own canvas. */
export interface RenderEnv {
  open(data: Uint8Array, password?: string): Promise<PDFDocumentProxy>;
  createCanvas(width: number, height: number): OffscreenCanvas;
  toJpeg(canvas: OffscreenCanvas, quality: number): Promise<Uint8Array>;
}

export async function openPdf(file: File, env: RenderEnv, password?: string): Promise<PDFDocumentProxy> {
  if (file.size === 0) throw errors.empty(file.name);
  try {
    return await env.open(new Uint8Array(await file.arrayBuffer()), password);
  } catch (error) {
    throw toAppError(error, file.name);
  }
}

/** Some of the page's text to leave out, and pdf.js's list of steps to find it with. */
type Without = { shows: Show[]; ops: Record<string, number> };
async function drawPage(page: PDFPageProxy, scale: number, env: RenderEnv, without?: Without) {
  const viewport = page.getViewport({ scale });
  const canvas = env.createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  const filter = without?.shows.length ? leaveOut(without.shows, without.ops) : null;
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff', ...(filter && { operationsFilter: filter.filter as never }) }).promise;
  filter?.restore();
  return canvas;
}

/** A page as pixels for the screen, without the time and blur of a JPEG. */
export async function pageBitmap(page: PDFPageProxy, scale: number, env: RenderEnv) {
  const bitmap = (await drawPage(page, scale, env)).transferToImageBitmap();
  page.cleanup();
  return bitmap;
}

export async function renderPage(page: PDFPageProxy, scale: number, quality: number, env: RenderEnv, without?: Without) {
  const canvas = await drawPage(page, scale, env, without);
  const jpeg = await env.toJpeg(canvas, quality);
  // Free the pixels now; waiting for garbage collection can exhaust memory on long files.
  canvas.width = canvas.height = 1;
  page.cleanup();
  return jpeg;
}

export async function pdfToImages(
  { file, options }: JobMap['pdfToImages'],
  onProgress: OnProgress,
  env: RenderEnv,
): Promise<JobResult> {
  onProgress(0, `Opening ${file.name}`);
  const doc = await openPdf(file, env);
  try {
    const indices = options.pages.trim()
      ? [...new Set(parseRanges(options.pages, doc.numPages).flatMap(rangeToIndices))]
      : Array.from({ length: doc.numPages }, (_, i) => i);
    const stem = baseName(file.name);
    const outputs = [];
    const reduced: number[] = [];
    for (const [done, index] of indices.entries()) {
      onProgress(done / indices.length, `Drawing page ${index + 1} (${done + 1} of ${indices.length})`);
      const page = await doc.getPage(index + 1);
      const { width, height } = page.getViewport({ scale: 1 });
      const wanted = options.dpi / 72;
      const scale = safeScale(width, height, wanted);
      if (scale < wanted) reduced.push(index + 1);
      const jpeg = await renderPage(page, scale, options.quality / 100, env);
      setJpegDpi(jpeg, Math.round(scale * 72));
      outputs.push({
        name: `${stem}-page-${padIndex(index + 1, doc.numPages)}.jpg`,
        blob: new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
      });
    }
    const notes = reduced.length
      ? [`Page ${reduced.join(', ')} is too large for ${options.dpi} DPI, so it was saved at the highest DPI that fits.`]
      : [];
    return { outputs, notes };
  } catch (error) {
    throw toAppError(error, file.name);
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** Draw a few spread-out pages for real and scale up. */
export async function estimatePdfToImages({ file, options }: JobMap['pdfToImages'], env: RenderEnv): Promise<number> {
  const doc = await openPdf(file, env);
  const count = doc.numPages;
  await doc.loadingTask.destroy();
  const wanted = options.pages.trim()
    ? [...new Set(parseRanges(options.pages, count).flatMap(rangeToIndices))]
    : Array.from({ length: count }, (_, i) => i);
  const picked = sample(wanted);
  const { outputs } = await pdfToImages({ file, options: { ...options, pages: picked.map((p) => p + 1).join() } }, () => {}, env);
  return (outputs.reduce((sum, o) => sum + o.blob.size, 0) / picked.length) * wanted.length;
}
