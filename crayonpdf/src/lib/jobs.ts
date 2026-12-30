import type { JobMessage, WorkerRequest } from '../workers/host';
import { AppError, fromErrorShape, toAppError } from './errors';
import { isServerKind } from './history';
import { officeToPdf } from './officeEngine';
import { runServerJob } from './serverJobs';
import type { JobKind, JobMap, JobResult, OnProgress, ServerKind } from './types';

/** Where the build put pdf.js's fonts, character maps and decoders. */
const pdfjsAssets = () => new URL('pdfjs/', document.baseURI).href;

const pdfWorker = () => new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' });
const renderWorker = () =>
  new Worker(new URL('../workers/render.worker.ts', import.meta.url), { type: 'module', name: pdfjsAssets() });
const createWorker: Record<Exclude<JobKind, 'officeToPdf'>, () => Worker> = {
  merge: pdfWorker,
  split: pdfWorker,
  compress: pdfWorker,
  imagesToPdf: pdfWorker,
  resize: pdfWorker,
  scan: pdfWorker,
  edit: pdfWorker,
  unlock: pdfWorker,
  protect: pdfWorker,
  pdfToImages: renderWorker,
  pdfToOffice: renderWorker,
  zip: () => new Worker(new URL('../workers/zip.worker.ts', import.meta.url), { type: 'module' }),
};
export const createThumbsWorker = () =>
  new Worker(new URL('../workers/thumbs.worker.ts', import.meta.url), { type: 'module', name: pdfjsAssets() });

export const createScanWorker = () => new Worker(new URL('../workers/scan.worker.ts', import.meta.url), { type: 'module' });

type Reply = Exclude<JobMessage, { type: 'progress' | 'error' }>;

/** Run one job, in its own worker or on the server. Aborting stops it at once and frees its memory. */
export async function runJob<K extends JobKind>(
  kind: K,
  payload: JobMap[K],
  { id, signal, onProgress }: { id: string; signal: AbortSignal; onProgress: (done: number | null, label: string) => void },
): Promise<JobResult> {
  if (isServerKind(kind)) return runServerJob(kind, payload as JobMap[ServerKind], { id, signal, onProgress });
  if (kind === 'officeToPdf') return officeToPdf(payload as JobMap['officeToPdf'], signal, onProgress);
  const reply = await callWorker({ kind, payload } as WorkerRequest, signal, onProgress);
  if (reply.type !== 'done') throw new Error('Unexpected reply');
  return reply.result;
}

/** A copy without its password, made on this device whichever build this is. */
export async function unlockHere(file: File, password: string): Promise<File> {
  const reply = await callWorker({ kind: 'unlock', payload: { file, password } } as WorkerRequest, new AbortController().signal, () => {});
  if (reply.type !== 'done') throw new Error('Unexpected reply');
  // Same name and date, so that it's recognised as the same file.
  return new File([reply.result.outputs[0]!.blob], file.name, { type: 'application/pdf', lastModified: file.lastModified });
}

/** Predict a job's output size in bytes by doing a small sample of the work. */
export async function estimateJob<K extends JobKind>(kind: K, payload: JobMap[K], signal: AbortSignal): Promise<number> {
  const reply = await callWorker({ kind, payload, estimate: true } as WorkerRequest, signal, () => {});
  if (reply.type !== 'estimate') throw new Error('Unexpected reply');
  return reply.bytes;
}

function callWorker(request: WorkerRequest, signal: AbortSignal, onProgress: OnProgress): Promise<Reply> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = createWorker[request.kind as Exclude<JobKind, 'officeToPdf'>]();
    const stop = () => {
      worker.terminate();
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      stop();
      reject(signal.reason);
    };
    signal.addEventListener('abort', onAbort);
    worker.onmessage = ({ data }: MessageEvent<JobMessage>) => {
      if (data.type === 'progress') return onProgress(data.done, data.label);
      stop();
      if (data.type === 'error') reject(fromErrorShape(data.error));
      else resolve(data);
    };
    worker.onerror = (event) => {
      stop();
      reject(
        event.message
          ? toAppError(new Error(event.message))
          : new AppError('unknown', 'This tool couldn’t start.', 'Check your connection, reload the page, then try again.'),
      );
    };
    worker.postMessage(request);
  });
}
