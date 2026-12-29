import type { ErrorShape } from './errors';
import type { JobKind, ServerKind } from './types';

/** Built for the conversion server (Docker), or for any plain web host, where the device does everything itself. */
export const HAS_SERVER = import.meta.env?.VITE_SERVER_TOOLS === 'on';
export const isServerKind = (kind: JobKind): kind is ServerKind => HAS_SERVER && (kind === 'officeToPdf' || kind === 'pdfToOffice' || kind === 'unlock');

export interface JobMeta {
  id: string;
  kind: JobKind;
  /** What the job works on, e.g. a file name. */
  label: string;
  /** Jobs started together, which are reported together. */
  batch?: string;
  status: 'waiting' | 'running' | 'done' | 'failed';
  createdAt: number;
  finishedAt?: number;
  /** Times this job has been started. A job that keeps taking the page down is not retried forever. */
  attempts: number;
  error?: ErrorShape;
  /** Total output size and file count, still shown after the files themselves are gone. */
  size?: number;
  count?: number;
  filesKept: boolean;
}

export const KEEP_JOBS = 20;
export const KEEP_DAYS = 7;
export const KEEP_BYTES = 300 * 1024 * 1024;
export const MAX_ATTEMPTS = 2;

export const isFinished = (job: { status: JobMeta['status'] }) => job.status === 'done' || job.status === 'failed';

/** Decide what old history to let go of. Unfinished work is never touched. */
export function planPrune(jobs: JobMeta[], now: number): { remove: string[]; dropFiles: string[] } {
  const finished = jobs.filter(isFinished).sort((a, b) => b.createdAt - a.createdAt);
  const oldest = now - KEEP_DAYS * 86_400_000;
  const remove = finished.filter((job, i) => i >= KEEP_JOBS || job.createdAt < oldest);
  const gone = new Set(remove);
  let bytes = 0;
  const dropFiles = finished.filter((job) => !gone.has(job) && job.filesKept && (bytes += job.size ?? 0) > KEEP_BYTES);
  return { remove: remove.map((j) => j.id), dropFiles: dropFiles.map((j) => j.id) };
}
