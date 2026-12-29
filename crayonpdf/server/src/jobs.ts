import { createWriteStream } from 'node:fs';
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Config } from './config.ts';
import { ConvertError, type Conversion, type Converter, type FailCode } from './convert.ts';

interface Job extends Conversion {
  id: string;
  status: 'uploading' | 'waiting' | 'running' | 'done' | 'failed';
  createdAt: number;
  dir: string;
  bytes: number;
  controller: AbortController;
  /** Settles when nothing is writing to the job's folder any more. */
  idle: Promise<unknown>;
  result?: string;
  size?: number;
  error?: FailCode;
}
export type JobView = { status: Job['status']; ahead?: number; size?: number; error?: FailCode };

export class Refused extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string) {
    super(code);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Jobs live in memory and their files in one folder each. Nothing survives a restart, on purpose: files can't
 * outlive the one-hour promise, and the app keeps its own copy and sends it again.
 */
export class Jobs {
  readonly #jobs = new Map<string, Job>();
  readonly #removing = new Map<string, Promise<void>>();
  readonly #config: Config;
  readonly #convert: Converter;
  readonly #log: (event: Record<string, unknown>) => void;
  #running = 0;
  #sweeper: ReturnType<typeof setInterval>;

  constructor(config: Config, convert: Converter, log: (event: Record<string, unknown>) => void) {
    this.#config = config;
    this.#convert = convert;
    this.#log = log;
    this.#sweeper = setInterval(() => void this.sweep(), 20_000);
    this.#sweeper.unref();
  }

  async start() {
    const { dataDir } = this.#config;
    await mkdir(dataDir, { recursive: true, mode: 0o700 });
    // Emptied rather than removed, because in Docker the folder itself is a mount.
    for (const name of await readdir(dataDir)) await rm(join(dataDir, name), { recursive: true, force: true });
  }

  async stop() {
    clearInterval(this.#sweeper);
    await Promise.all([...this.#jobs.keys()].map((id) => this.remove(id)));
  }

  /** Take in a file and queue it. Sending the same id again is harmless: the first one stands. */
  async add(id: string, conversion: Conversion, body: Readable, length: number): Promise<JobView> {
    if (!this.view(id)) await this.remove(id); // expired or still being deleted: let that finish first
    const existing = this.view(id);
    if (existing) {
      body.resume();
      if (existing.status === 'uploading') throw new Refused(409, 'uploading');
      return existing;
    }
    const { maxUploadBytes, maxStorageBytes, maxJobs, dataDir } = this.#config;
    if (length > maxUploadBytes) throw new Refused(413, 'too-large');
    const used = [...this.#jobs.values()].reduce((sum, j) => sum + j.bytes, 0);
    if (this.#jobs.size >= maxJobs || used + length > maxStorageBytes) throw new Refused(503, 'busy');

    const dir = join(dataDir, id);
    const job: Job = {
      ...conversion, id, dir, status: 'uploading', createdAt: Date.now(), bytes: length,
      controller: new AbortController(), idle: Promise.resolve(),
    };
    this.#jobs.set(id, job);
    let received = 0;
    const count = new Transform({
      transform(chunk: Buffer, _, next) {
        received += chunk.length;
        next(received > length ? new Refused(413, 'too-large') : null, chunk);
      },
    });
    const upload = (async () => {
      await mkdir(dir, { mode: 0o700 });
      await pipeline(body, count, createWriteStream(join(dir, `input.${job.from}`)), { signal: job.controller.signal });
      if (received !== length || received === 0) throw new Refused(400, 'incomplete');
    })();
    job.idle = upload.catch(() => {});
    try {
      await upload;
    } catch (error) {
      await this.remove(id);
      throw error;
    }
    job.status = 'waiting';
    this.#pump();
    return this.view(id)!;
  }

  view(id: string): JobView | null {
    const job = this.#jobs.get(id);
    if (!job || this.#expired(job)) return null;
    const { status, size, error } = job;
    if (status !== 'waiting') return { status, size, error };
    const waiting = [...this.#jobs.values()].filter((j) => j.status === 'waiting');
    return { status, ahead: waiting.indexOf(job) };
  }

  result(id: string): { path: string; size: number } | null {
    const job = this.#jobs.get(id);
    return job?.result && !this.#expired(job) ? { path: job.result, size: job.size! } : null;
  }

  /** Stop the job if it's running, and delete its files. */
  async remove(id: string): Promise<void> {
    const job = this.#jobs.get(id);
    if (!job) return this.#removing.get(id);
    this.#jobs.delete(id);
    job.controller.abort(new Error('Removed'));
    const removing = job.idle
      .then(() => rm(job.dir, { recursive: true, force: true, maxRetries: 3 }))
      .finally(() => this.#removing.delete(id));
    this.#removing.set(id, removing);
    return removing;
  }

  async sweep() {
    const old = [...this.#jobs.values()].filter((j) => this.#expired(j));
    await Promise.all(old.map((j) => this.remove(j.id)));
  }

  #expired = (job: Job) => Date.now() - job.createdAt >= this.#config.keepMs;

  #pump() {
    while (this.#running < this.#config.concurrency) {
      const job = [...this.#jobs.values()].find((j) => j.status === 'waiting');
      if (!job) return;
      job.status = 'running';
      this.#running++;
      job.idle = this.#run(job).finally(() => {
        this.#running--;
        this.#pump();
      });
    }
  }

  async #run(job: Job) {
    const started = Date.now();
    const input = join(job.dir, `input.${job.from}`);
    try {
      const path = await this.#convert(input, job.dir, job, { signal: job.controller.signal, timeoutMs: this.#config.timeoutMs });
      job.size = (await stat(path)).size;
      job.bytes = job.size;
      job.result = path;
      job.status = 'done';
    } catch (error) {
      if (job.controller.signal.aborted) return;
      job.status = 'failed';
      job.error = error instanceof ConvertError ? error.code : 'failed';
      job.bytes = 0;
      if (job.error === 'failed') this.#log({ msg: 'conversion failed', detail: String(error).replaceAll(job.id, '…').slice(0, 500) });
    }
    job.password = undefined;
    // The original has done its job. Don't keep it for the rest of the hour.
    await rm(input, { force: true });
    this.#log({ msg: 'job', from: job.from, to: job.to, status: job.status, error: job.error, ms: Date.now() - started });
  }
}
