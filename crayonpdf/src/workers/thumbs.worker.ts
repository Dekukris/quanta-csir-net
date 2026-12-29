import type { PDFDocumentProxy } from 'pdfjs-dist';
import { toAppError, toErrorShape, type ErrorShape } from '../lib/errors';
import { openPdf, renderPage } from '../lib/processors/pdfToImages';
import { createRenderEnv } from './pdfjsEnv';

export type ThumbRequest =
  | { id: number; type: 'open'; doc: string; file: File }
  | { id: number; type: 'page'; doc: string; index: number }
  | { id: number; type: 'close'; doc: string };
export type ThumbReply = { id: number } & ({ ok: true; value: unknown } | { ok: false; error: ErrorShape });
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
  const jpeg = await renderPage(page, LONG_SIDE / Math.max(width, height), 0.8, env);
  return new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
}

self.addEventListener('message', async ({ data }: MessageEvent<ThumbRequest>) => {
  let reply: ThumbReply;
  try {
    reply = { id: data.id, ok: true, value: await handle(data) };
  } catch (error) {
    reply = { id: data.id, ok: false, error: toErrorShape(toAppError(error)) };
  }
  self.postMessage(reply);
});
