import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { errors, toAppError } from '../errors';
import { baseName, padIndex } from '../format';
import { parseRanges, rangeToIndices } from '../pageRange';
import type { JobMap, JobResult, OnProgress } from '../types';
import { safeScale } from './codec';
import type { Matrix, Ops } from './matrix';
import { pictureFilter } from './pictures';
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

/** Some of the page's text and pictures to leave out, and pdf.js's list of steps to find them with. */
type Without = { shows: Show[]; pictures?: Matrix[]; ops: Ops };
/** Part of a page, as shares of its size. */
export interface Part { x: number; y: number; w: number; h: number }
async function drawPage(page: PDFPageProxy, scale: number, env: RenderEnv, without?: Without) {
  const viewport = page.getViewport({ scale });
  const canvas = env.createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  const filters = [without?.shows.length && leaveOut(without.shows, without.ops), without?.pictures?.length && pictureFilter(page, without.ops, without.pictures, 'others')].filter((f) => !!f);
  const operationsFilter = (step: number, list: never) => filters.map((f) => f.filter(step, list)).every(Boolean);
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff', ...(filters.length && { operationsFilter: operationsFilter as never }) }).promise;
  for (const f of filters) f.restore();
  return canvas;
}

/** A page, or part of one, as pixels for the screen. Without the time and blur of a JPEG. `started` gets a way to stop. */
export async function pageBitmap(page: PDFPageProxy, scale: number, part: Part, env: RenderEnv, started: (task: { cancel: () => void }) => void) {
  const { width, height } = page.getViewport({ scale });
  const viewport = page.getViewport({ scale, offsetX: -Math.round(part.x * width), offsetY: -Math.round(part.y * height) });
  const canvas = env.createCanvas(Math.max(1, Math.round(part.w * width)), Math.max(1, Math.round(part.h * height)));
  const task = page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff' });
  started(task);
  await task.promise;
  return canvas.transferToImageBitmap();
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
