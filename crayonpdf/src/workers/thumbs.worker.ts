import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Size } from '../lib/edit';
import { openPdf, renderPage } from '../lib/processors/pdfToImages';
import { createRenderEnv } from './pdfjsEnv';
import { serveRpc } from './rpc';

export type ThumbRequest =
  | { type: 'open'; doc: string; file: File }
  | { type: 'page'; doc: string; index: number; longSide?: number }
  /** The page's size in points, as it's shown. */
  | { type: 'size'; doc: string; index: number }
  | { type: 'close'; doc: string };
export interface OpenedPdf {
  pageCount: number;
  /** True when the file is encrypted, even if it opens without asking for a password. */
  restricted: boolean;
}

const LONG_SIDE = 320;
const env = createRenderEnv(self.name);
const docs = new Map<string, Promise<PDFDocumentProxy>>();

async function handle(request: ThumbRequest): Promise<unknown> {
  if (request.type === 'open') {
    const opening = openPdf(request.file, env);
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
  const page = await doc.getPage(request.index + 1);
  const { width, height } = page.getViewport({ scale: 1 });
  if (request.type === 'size') return { width, height } satisfies Size;
  const jpeg = await renderPage(page, (request.longSide ?? LONG_SIDE) / Math.max(width, height), 0.8, env);
  return new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
}

serveRpc(handle);
