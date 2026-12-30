import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Box, Size } from '../lib/edit';
import type { Matrix } from '../lib/processors/matrix';
import { pictureFilter, readPictures, viewportOf } from '../lib/processors/pictures';
import { readPageText } from '../lib/processors/pageText';
import { safeScale } from '../lib/processors/codec';
import { openPdf, pageBitmap, renderPage, type Part } from '../lib/processors/pdfToImages';
import { fontFor, readRuns, type Show } from '../lib/processors/textRuns';
import { createRenderEnv, OPS } from './pdfjsEnv';
import { serveRpc } from './rpc';

export type ThumbRequest =
  | { type: 'open'; doc: string; file: File; password?: string }
  | { type: 'page'; doc: string; index: number; longSide?: number; without?: Show[]; pulled?: Matrix[] }
  /** The page's size in points, as it's shown. */
  | { type: 'size'; doc: string; index: number }
  /** Every page's size. */
  | { type: 'sizes'; doc: string }
  /**
   * The page, or part of it, as an ImageBitmap. The whole page would be `width` pixels wide, or less if that's too much
   * to hold. Asking again with the same key stops the earlier one.
   */
  | { type: 'bitmap'; doc: string; index: number; width: number; part: Part; key: string }
  /** The page has scrolled away: stop drawing it and free its memory. */
  | { type: 'leave'; doc: string; index: number }
  /** The page's own pictures. */
  | { type: 'pictures'; doc: string; index: number }
  /** One of them, on its own. */
  | { type: 'picture'; doc: string; index: number; at: Matrix; box: Box }
  /** The page's words and links, and where they are. */
  | { type: 'text'; doc: string; index: number }
  /** The page's text as lines that can be changed. */
  | { type: 'runs'; doc: string; index: number }
  /** The font used by one of the page's "show text" instructions. */
  | { type: 'font'; doc: string; index: number; show: number }
  | { type: 'close'; doc: string };
export interface OpenedPdf {
  pageCount: number;
  /** True when the file is encrypted, even if it opens without asking for a password. */
  restricted: boolean;
}

const LONG_SIDE = 320;
/** About 64 MB of memory for one page. */
const SCREEN_PIXELS = 16_000_000;
const env = createRenderEnv(self.name);
/** What's being drawn for the reader, by page and then by key. */
const drawing = new Map<string, Map<string, { cancel: () => void }>>();
const docs = new Map<string, Promise<PDFDocumentProxy>>();

async function handle(request: ThumbRequest): Promise<unknown> {
  if (request.type === 'open') {
    const opening = openPdf(request.file, env, request.password);
    docs.set(request.doc, opening);
    const doc = await opening;
    return { pageCount: doc.numPages, restricted: (await doc.getPermissions()) !== null } satisfies OpenedPdf;
  }
  const doc = await docs.get(request.doc);
  if (!doc) throw new Error('This file was already closed.');
  if (request.type === 'close') {
    docs.delete(request.doc);
    await doc.loadingTask.destroy();
    return null;
  }
  const sizeOf = (page: PDFPageProxy): Size => {
    const { width, height } = page.getViewport({ scale: 1 });
    return { width, height };
  };
  if (request.type === 'sizes') return Promise.all(Array.from({ length: doc.numPages }, async (_, i) => sizeOf(await doc.getPage(i + 1))));
  const page = await doc.getPage(request.index + 1);
  if (request.type === 'leave') {
    const place = `${request.doc}/${request.index}`;
    drawing.get(place)?.forEach((task) => task.cancel());
    drawing.delete(place);
    page.cleanup();
    return null;
  }
  if (request.type === 'pictures') return readPictures(page, OPS);
  if (request.type === 'picture') return onePicture(page, request.at, request.box);
  if (request.type === 'text') return readPageText(page, doc);
  if (request.type === 'runs') return readRuns(page, OPS);
  if (request.type === 'font') return fontFor(page, OPS, request.show);
  const { width, height } = sizeOf(page);
  if (request.type === 'size') return { width, height } satisfies Size;
  if (request.type === 'bitmap') {
    const { part, key } = request;
    const place = `${request.doc}/${request.index}`;
    let tasks = drawing.get(place);
    if (!tasks) drawing.set(place, (tasks = new Map()));
    tasks.get(key)?.cancel();
    const scale = safeScale(width * part.w, height * part.h, request.width / width, SCREEN_PIXELS);
    let mine: { cancel: () => void } | null = null;
    try {
      return await pageBitmap(page, scale, part, env, (task) => tasks.set(key, (mine = task)));
    } finally {
      if (tasks.get(key) === mine) tasks.delete(key);
    }
  }
  const jpeg = await renderPage(page, (request.longSide ?? LONG_SIDE) / Math.max(width, height), 0.8, env, { shows: request.without ?? [], pictures: request.pulled, ops: OPS });
  return new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
}

/** Sharp enough to be made bigger, with whatever is clear in it left clear. */
async function onePicture(page: PDFPageProxy, at: Matrix, box: Box) {
  const scale = safeScale(box.w, box.h, Math.min(4, 2000 / Math.max(box.w, box.h)), SCREEN_PIXELS);
  const viewport = viewportOf(page, box, scale);
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  const { filter, restore } = pictureFilter(page, OPS, [at], 'these');
  await page.render({ canvas: null, canvasContext: canvas.getContext('2d') as unknown as CanvasRenderingContext2D, viewport, background: 'rgba(0,0,0,0)', operationsFilter: filter as never }).promise;
  restore();
  return canvas.convertToBlob({ type: 'image/webp', quality: 0.92 }); // where that isn't known, it's a PNG
}

serveRpc(handle);
