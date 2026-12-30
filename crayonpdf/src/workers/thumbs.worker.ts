import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Size } from '../lib/edit';
import { readPageText } from '../lib/processors/pageText';
import { safeScale } from '../lib/processors/codec';
import { openPdf, pageBitmap, renderPage } from '../lib/processors/pdfToImages';
import { fontFor, readRuns, type Show } from '../lib/processors/textRuns';
import { createRenderEnv, OPS } from './pdfjsEnv';
import { serveRpc } from './rpc';

export type ThumbRequest =
  | { type: 'open'; doc: string; file: File; password?: string }
  | { type: 'page'; doc: string; index: number; longSide?: number; without?: Show[] }
  /** The page's size in points, as it's shown. */
  | { type: 'size'; doc: string; index: number }
  /** Every page's size. */
  | { type: 'sizes'; doc: string }
  /** The page as an ImageBitmap this many pixels wide, or less if that's too much to hold. */
  | { type: 'bitmap'; doc: string; index: number; width: number }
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
  if (request.type === 'text') return readPageText(page, doc);
  if (request.type === 'runs') return readRuns(page, OPS);
  if (request.type === 'font') return fontFor(page, OPS, request.show);
  const { width, height } = sizeOf(page);
  if (request.type === 'size') return { width, height } satisfies Size;
  if (request.type === 'bitmap') return pageBitmap(page, safeScale(width, height, request.width / width, SCREEN_PIXELS), env);
  const jpeg = await renderPage(page, (request.longSide ?? LONG_SIDE) / Math.max(width, height), 0.8, env, { shows: request.without ?? [], ops: OPS });
  return new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
}

serveRpc(handle);
