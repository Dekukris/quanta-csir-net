import { AppError, toAppError, toErrorShape } from './errors';
import type { JobFiles } from './db';
import { isFinished, isServerKind, KEEP_DAYS, MAX_ATTEMPTS, planPrune, type JobMeta } from './history';
import { runJob } from './jobs';
import { discard } from './serverJobs';
import { createStore } from './store';
import type { JobKind, JobMap, JobResult } from './types';

export interface QueueJob extends JobMeta {
  /** 0-1, or null when there's no telling how long is left. */
  done: number | null;
  step: string;
}

/**
 * Every job in the app goes through here. Jobs on this device run one at a time, so heavy ones don't fight over
 * memory. Server jobs have a lane of their own, so one that's waiting for a connection holds up nothing else.
 * Work is saved to IndexedDB as it's added and carries on after a refresh or crash. Saving is best effort:
 * if storage is full or blocked, jobs still run, they just can't be resumed.
 */
export const queue = createStore<QueueJob[]>([]);

/** Jobs whose own tool screen is open right now. */
export const onScreen = new Set<string>();

type Listener = (jobs: QueueJob[]) => void;
const listeners = new Set<Listener>();
/** Called once everything that was started together has finished. */
export function onBatchFinished(listener: Listener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const files = new Map<string, JobFiles>();
const releases = new Map<string, () => void>();
export type Lane = 'device' | 'server';
export const laneOf = (job: { kind: JobKind }): Lane => (isServerKind(job.kind) ? 'server' : 'device');
const running = new Map<Lane, { id: string; controller: AbortController }>();

const patch = (id: string, change: Partial<QueueJob>) => queue.set(queue.get().map((j) => (j.id === id ? { ...j, ...change } : j)));
const find = (id: string) => queue.get().find((j) => j.id === id);
const toMeta = ({ done: _done, step: _step, ...meta }: QueueJob): JobMeta => meta;

// Dexie loads on first use, which keeps it out of the first paint.
type Db = (typeof import('./db'))['db'];
let opened: Promise<{ db: Db }> | null = null;
const openDb = () => (opened ??= import('./db').catch((error) => {
  opened = null; // e.g. the connection dropped: try again next time
  throw error;
}));
let writes: Promise<unknown> = Promise.resolve();
/** Writes run in order, and a failed one never stops the app. */
function save(write: (db: Db) => Promise<unknown>): Promise<unknown> {
  return (writes = writes.then(async () => write((await openDb()).db)).catch((e) => console.info('Not saved for later:', e)));
}

/** Hold a lock for as long as this tab owns the job, so a second tab doesn't pick up the same work. */
function claim(id: string, ifAvailable = false): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(`crayonpdf-job-${id}`, { ifAvailable }, (lock) => {
        resolve(lock !== null);
        return lock ? new Promise<void>((release) => releases.set(id, release)) : undefined;
      })
      .catch(() => resolve(true));
  });
}
function release(id: string) {
  releases.get(id)?.();
  releases.delete(id);
}

export function labelFor(payload: JobMap[JobKind]): string {
  const p = payload as Partial<{ file: File; files: { name: string }[]; items: { file: File }[]; pages: { file: File }[] }>;
  const names = p.file ? [p.file.name] : (p.files ?? (p.items ?? p.pages)!.map((i) => i.file)).map((f) => f.name);
  return names.length > 1 ? `${names[0]} and ${names.length - 1} more` : names[0]!;
}

/** What's written to disk. A password is only ever kept in memory. */
const toSave = (payload: JobMap[JobKind]) => ('password' in payload ? { ...payload, password: undefined } : payload);

/** Add one job per payload. Returns their ids. */
export function enqueue<K extends JobKind>(kind: K, payloads: JobMap[K][]): string[] {
  const now = Date.now();
  const batch = crypto.randomUUID();
  const jobs = payloads.map((payload, i): QueueJob => ({
    id: crypto.randomUUID(), kind, batch, label: labelFor(payload), status: 'waiting',
    createdAt: now + i, attempts: 0, filesKept: true, done: 0, step: 'Waiting',
  }));
  jobs.forEach((job, i) => {
    files.set(job.id, { id: job.id, payload: payloads[i]! });
    void claim(job.id);
    void save((db) => db.transaction('rw', db.jobs, db.files, async () => {
      await db.jobs.put(toMeta(job));
      await db.files.put({ id: job.id, payload: toSave(payloads[i]!) });
    }));
  });
  queue.set([...queue.get(), ...jobs]);
  pump();
  return jobs.map((j) => j.id);
}

function pump() {
  void pumpLane('device');
  void pumpLane('server');
}

async function pumpLane(lane: Lane): Promise<void> {
  if (running.has(lane)) return;
  const job = queue.get().find((j) => j.status === 'waiting' && laneOf(j) === lane);
  if (!job) return;
  const controller = new AbortController();
  running.set(lane, { id: job.id, controller });
  const attempts = job.attempts + 1;
  patch(job.id, { status: 'running', attempts, step: 'Starting' });
  try {
    // On a resumed job, record the attempt before starting: if this one crashes the tab, it must count.
    const saved = save((db) => db.jobs.update(job.id, { status: 'running', attempts }));
    if (job.attempts > 0) await saved;
    const payload = files.get(job.id)?.payload;
    if (!payload) throw new AppError('unknown', 'The file for this job is no longer saved.', 'Add the file again to start over.');
    const result = await runJob(job.kind, payload as JobMap[JobKind], {
      id: job.id,
      signal: controller.signal,
      onProgress: (done, step) => patch(job.id, { done, step }),
    });
    finish(job.id, { status: 'done', count: result.outputs.length, size: result.outputs.reduce((s, o) => s + o.blob.size, 0) }, { id: job.id, result });
  } catch (error) {
    if (!controller.signal.aborted) finish(job.id, { status: 'failed', error: toErrorShape(toAppError(error)) });
  } finally {
    running.delete(lane);
    pump();
  }
}

function finish(id: string, change: Partial<QueueJob>, kept?: JobFiles) {
  if (kept) files.set(id, kept); // the result replaces the input, which is no longer needed
  patch(id, { ...change, finishedAt: Date.now(), done: 1 });
  const job = find(id);
  if (!job) return;
  void save((db) => db.transaction('rw', db.jobs, db.files, async () => {
    await db.jobs.put(toMeta(job));
    if (kept) await db.files.put(kept);
  }));
  release(id);
  const together = job.batch ? queue.get().filter((j) => j.batch === job.batch) : [job];
  if (together.every(isFinished)) listeners.forEach((listener) => listener(together));
  prune();
}

function prune() {
  const { remove, dropFiles } = planPrune(queue.get().map(toMeta), Date.now());
  if (remove.length) forget(remove);
  if (!dropFiles.length) return;
  const drop = new Set(dropFiles);
  queue.set(queue.get().map((j) => (drop.has(j.id) ? { ...j, filesKept: false } : j)));
  dropFiles.forEach((id) => files.delete(id));
  void save(async (db) => {
    await db.files.bulkDelete(dropFiles);
    await db.jobs.where('id').anyOf(dropFiles).modify({ filesKept: false });
  });
}

/** Remove jobs entirely, stopping any that are running. */
export function forget(ids: string[]) {
  const gone = new Set(ids);
  // Started before a refresh and not picked up again yet: the server may still have the file.
  queue.get().filter((j) => gone.has(j.id) && isServerKind(j.kind) && j.status === 'waiting' && j.attempts > 0).forEach((j) => void discard(j.id));
  queue.set(queue.get().filter((j) => !gone.has(j.id)));
  for (const { id, controller } of running.values()) if (gone.has(id)) controller.abort();
  ids.forEach((id) => {
    files.delete(id);
    release(id);
  });
  void save((db) => db.transaction('rw', db.jobs, db.files, () => Promise.all([db.jobs.bulkDelete(ids), db.files.bulkDelete(ids)])));
}

export const clearHistory = () => forget(queue.get().filter(isFinished).map((j) => j.id));

export async function retry(id: string) {
  await loadFiles(id);
  void claim(id);
  patch(id, { status: 'waiting', batch: crypto.randomUUID(), attempts: 0, error: undefined, done: 0, step: 'Waiting', finishedAt: undefined });
  const job = find(id);
  if (job) void save((db) => db.jobs.put(toMeta(job)));
  pump();
}

async function loadFiles(id: string): Promise<JobFiles | undefined> {
  if (!files.has(id)) {
    await save(async (db) => {
      const saved = await db.files.get(id);
      if (saved) files.set(id, saved);
    });
  }
  return files.get(id);
}
export const loadResult = async (id: string): Promise<JobResult | null> => (await loadFiles(id))?.result ?? null;
/** The result if it's already in memory. Always true for jobs that finished in this tab. */
export const peekResult = (id: string): JobResult | null => files.get(id)?.result ?? null;

let restored: Promise<unknown> | null = null;
/** Bring back history, and carry on with anything a refresh or crash interrupted. */
export function restoreQueue() {
  return (restored ??= save(async (db) => {
    const known = new Set(queue.get().map((j) => j.id));
    const saved = (await db.jobs.orderBy('createdAt').toArray()).filter((j) => !known.has(j.id));
    const back: QueueJob[] = [];
    for (const job of saved) {
      if (isFinished(job)) {
        back.push({ ...job, done: 1, step: '' });
        continue;
      }
      if (!(await claim(job.id, true))) continue; // another tab is working on it
      const input = await db.files.get(job.id);
      if (input) files.set(job.id, input);
      // A server job can't take the page down, however often it's interrupted.
      if (job.attempts >= MAX_ATTEMPTS && !isServerKind(job.kind)) {
        const error = { code: 'unknown', message: 'This job stopped the app twice, so it was set aside.', hint: 'Try fewer pages or a lower quality, or retry with other tabs closed.' } as const;
        const failed: JobMeta = { ...job, status: 'failed', error, finishedAt: Date.now() };
        await db.jobs.put(failed);
        release(job.id);
        back.push({ ...failed, done: 1, step: '' });
      } else back.push({ ...job, status: 'waiting', done: 0, step: 'Waiting' });
    }
    await db.drafts.filter((d) => d.savedAt < Date.now() - KEEP_DAYS * 86_400_000).delete();
    queue.set([...back, ...queue.get()]);
    prune();
    pump();
  }));
}
