import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KEEP_BYTES, planPrune, type JobMeta } from '../../src/lib/history';
import type { JobResult, OnProgress } from '../../src/lib/types';

const DAY = 86_400_000;
const meta = (id: string, change: Partial<JobMeta> = {}): JobMeta =>
  ({ id, kind: 'compress', label: `${id}.pdf`, status: 'done', createdAt: 100 * DAY, attempts: 1, filesKept: true, size: 1000, ...change });

describe('planPrune', () => {
  it('keeps the 20 newest finished jobs and never touches unfinished ones', () => {
    const jobs = Array.from({ length: 25 }, (_, i) => meta(`j${i}`, { createdAt: 100 * DAY + i }));
    const plan = planPrune([...jobs, meta('old-but-waiting', { status: 'waiting', createdAt: 0 })], 100 * DAY + 50);
    expect(plan.remove.sort()).toEqual(['j0', 'j1', 'j2', 'j3', 'j4']);
  });
  it('drops jobs after a week, and the oldest files once space runs out', () => {
    const plan = planPrune([
      meta('old', { createdAt: 92 * DAY }), meta('big', { size: KEEP_BYTES * 0.7, createdAt: 99 * DAY }), meta('new', { size: KEEP_BYTES * 0.6, createdAt: 99.5 * DAY }),
    ], 100 * DAY);
    expect(plan).toEqual({ remove: ['old'], dropFiles: ['big'] });
  });
});

// The queue is a module with its own memory. Loading it afresh is what a page reload does.
type Run = (payload: { file: File }, onProgress: OnProgress, signal: AbortSignal) => Promise<JobResult>;
const connections: { close(): void }[] = [];
async function newPage(run: Run) {
  vi.resetModules();
  vi.doMock('../../src/lib/jobs', () => ({
    runJob: (_kind: string, payload: { file: File }, { signal, onProgress }: { signal: AbortSignal; onProgress: OnProgress }) =>
      Promise.race([run(payload, onProgress, signal), new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))]),
  }));
  vi.stubGlobal('document', { documentElement: { dataset: {} } });
  const { db } = await import('../../src/lib/db');
  connections.push(db);
  return { ...(await import('../../src/lib/queue')), db };
}
const works: Run = async ({ file }) => ({ outputs: [{ name: `${file.name}-out`, blob: new Blob(['ok']) }], notes: [] });
const hangs: Run = () => new Promise(() => {});
const payload = (name: string) => ({ file: new File(['data'], name), mode: { kind: 'preset', quality: 'low' } }) as const;
const until = (check: () => unknown) => vi.waitFor(async () => expect(await check()).toBeTruthy(), { timeout: 2000 });

describe('queue', () => {
  beforeEach(async () => {
    // Cut off the last test's pages, or their late saves could land after the clean-up below.
    connections.splice(0).forEach((db) => db.close());
    // Deleting waits for writes already under way, which clearing the tables would not.
    await (await newPage(works)).db.delete();
    vi.stubGlobal('navigator', {});
  });

  it('runs jobs one at a time, in order, and one failure does not stop the rest', async () => {
    const seen: string[] = [];
    let active = 0;
    const page = await newPage(async (p, onProgress, signal) => {
      expect(++active).toBe(1);
      seen.push(p.file.name);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      if (p.file.name === 'b') throw new Error('Failed to parse');
      return works(p, onProgress, signal);
    });
    page.enqueue('compress', [payload('a'), payload('b'), payload('c')]);
    await until(() => page.queue.get().every((j) => j.finishedAt));
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(page.queue.get().map((j) => j.status)).toEqual(['done', 'failed', 'done']);
  });

  it('carries on after a reload, then keeps the result in history', async () => {
    const before = await newPage(hangs);
    before.enqueue('compress', [payload('a'), payload('b')]);
    await until(async () => (await before.db.jobs.where('id').notEqual('').toArray()).some((j) => j.status === 'running') && (await before.db.files.count()) === 2);

    const after = await newPage(works);
    await after.restoreQueue();
    await until(() => after.queue.get().length === 2 && after.queue.get().every((j) => j.status === 'done'));
    const id = after.queue.get()[0]!.id;
    await until(async () => (await after.db.jobs.get(id))?.status === 'done');

    const later = await newPage(works);
    await later.restoreQueue();
    expect(later.queue.get().map((j) => j.label)).toEqual(['a', 'b']);
    // Node's structured clone loses File names, so names after a reload are checked in the browser tests.
    expect((await later.loadResult(id))?.outputs).toHaveLength(1);
    expect((await later.db.files.get(id))?.payload).toBeUndefined(); // the input is let go once it's done
  });

  it('gives up on a job that keeps taking the page down', async () => {
    let page = await newPage(hangs);
    page.enqueue('compress', [payload('bomb')]);
    for (let load = 1; load <= 2; load++) {
      await until(async () => (await page.db.jobs.toArray())[0]?.attempts === load);
      page = await newPage(hangs);
      await page.restoreQueue();
    }
    expect(page.queue.get()[0]).toMatchObject({ status: 'failed', error: { message: expect.stringContaining('twice') } });
  });

  it('a server job that is stuck waiting never holds up work on this device', async () => {
    const page = await newPage((p, o, s) => (p.file.name === 'slides.pptx' ? hangs(p, o, s) : works(p, o, s)));
    page.enqueue('officeToPdf', [{ file: new File(['x'], 'slides.pptx'), quality: 'high' }]);
    page.enqueue('compress', [payload('a')]);
    await until(() => page.queue.get()[1]!.status === 'done');
    expect(page.queue.get()[0]!.status).toBe('running');
  });

  it('a server job is picked up again however many times it is interrupted', async () => {
    let page = await newPage(hangs);
    const [id] = page.enqueue('officeToPdf', [{ file: new File(['x'], 'slides.pptx'), quality: 'high' }]);
    for (let load = 1; load <= 4; load++) {
      await until(async () => (await page.db.jobs.toArray())[0]?.attempts === load);
      page = await newPage(hangs);
      await page.restoreQueue();
    }
    expect(page.queue.get()[0]).toMatchObject({ id, status: 'running' }); // the same id, so the server knows it
  });

  it('reports files started together once, when the last one finishes', async () => {
    const page = await newPage(async (p, o, s) => {
      if (p.file.name === 'b') throw new Error('Failed to parse');
      return works(p, o, s);
    });
    const reports: string[] = [];
    page.onBatchFinished((jobs) => reports.push(jobs.map((j) => `${j.label} ${j.status}`).join(', ')));
    page.enqueue('compress', [payload('a'), payload('b')]);
    page.enqueue('compress', [payload('c')]);
    await until(() => page.queue.get().every((j) => j.finishedAt));
    expect(reports).toEqual(['a done, b failed', 'c done']);
  });

  it('never writes a password to disk', async () => {
    const page = await newPage(() => new Promise(() => {}));
    const [id] = page.enqueue('unlock', [{ ...payload('a'), password: 's3cret' }]);
    const { db } = await import('../../src/lib/db');
    await until(async () => await db.files.get(id!));
    const saved = (await db.files.get(id!))!.payload;
    expect(saved).toHaveProperty('file');
    expect(Object.values(saved!)).not.toContain('s3cret');
  });

  it('forgets a cancelled job and moves on to the next', async () => {
    const page = await newPage((p, o, s) => (p.file.name === 'a' ? hangs(p, o, s) : works(p, o, s)));
    const [a] = page.enqueue('compress', [payload('a'), payload('b')]);
    page.forget([a!]);
    await until(() => page.queue.get().length === 1 && page.queue.get()[0]!.status === 'done');
    await until(async () => (await page.db.jobs.count()) === 1);
  });
});
