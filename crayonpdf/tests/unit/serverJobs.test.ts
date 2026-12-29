import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../server/src/app.ts';
import { defaults, type Config } from '../../server/src/config.ts';
import { ConvertError, type Converter } from '../../server/src/convert.ts';
import { runServerJob } from '../../src/lib/serverJobs';

// The app's side of a server job, run against the real server with only the conversion itself replaced.
const echo: Converter = async (input, dir) => {
  await writeFile(join(dir, 'result'), `converted ${await readFile(input, 'utf8')}`);
  return join(dir, 'result');
};
const stuck: Converter = (_i, _d, _j, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));

let dir: string;
let port = 0;
let server: Awaited<ReturnType<typeof buildApp>> | null = null;
const startServer = async (convert: Converter = echo, change: Partial<Config> = {}) => {
  server = await buildApp({ ...defaults, dataDir: dir, ...change }, { convert, log: false });
  await server.app.listen({ port, host: '127.0.0.1' });
  port = (server.app.server.address() as { port: number }).port;
  vi.stubGlobal('document', { baseURI: `http://127.0.0.1:${port}/` });
};
const stopServer = async () => {
  await server?.app.close();
  server = null;
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'crayon-client-'));
  port = 0;
});
afterEach(async () => {
  await stopServer();
  await rm(dir, { recursive: true, force: true });
});

const uploads: URL[] = [];
const upload = async (url: URL, file: File, signal: AbortSignal) => {
  uploads.push(url);
  const response = await fetch(url, { method: 'PUT', body: await file.arrayBuffer(), signal, headers: { 'Content-Type': 'application/octet-stream' } });
  return { status: response.status, body: await response.json() };
};
function begin(id = crypto.randomUUID()) {
  uploads.length = 0;
  const controller = new AbortController();
  const labels: string[] = [];
  const done = runServerJob('officeToPdf', { file: new File(['hello'], 'Secret plans.docx'), quality: 'high' }, {
    id, signal: controller.signal, upload, delay: 15, onProgress: (_, label) => labels.at(-1) !== label && labels.push(label),
  });
  done.catch(() => {});
  return { id, done, labels, cancel: () => controller.abort(new Error('Cancelled')) };
}
const until = (check: () => unknown) => vi.waitFor(async () => expect(await check()).toBeTruthy(), { timeout: 5000 });

describe('server jobs', () => {
  it('returns the result under the original name, then leaves nothing on the server', async () => {
    await startServer();
    const { outputs } = await begin().done;
    expect(outputs[0]!.name).toBe('Secret plans.pdf');
    expect(await outputs[0]!.blob.text()).toBe('converted hello');
    expect(String(uploads[0])).not.toMatch(/secret|plans/i); // names stay on this device
    await until(async () => (await readdir(dir)).length === 0);
  });

  it('waits for a server that is down, then carries on by itself', async () => {
    await startServer();
    await stopServer();
    const job = begin();
    await until(() => job.labels.some((l) => l.startsWith('Can’t reach the server')));
    expect(uploads).toHaveLength(0);
    await startServer();
    expect((await job.done).outputs).toHaveLength(1);
  });

  it('sends the file again when the server restarts halfway', async () => {
    await startServer(stuck);
    const job = begin();
    await until(() => job.labels.includes('Converting'));
    await stopServer();
    await startServer(echo);
    expect(await (await job.done).outputs[0]!.blob.text()).toBe('converted hello');
    expect(uploads).toHaveLength(2);
  });

  it('picks up a finished conversion after a refresh without sending the file again', async () => {
    let release = () => {};
    await startServer(async (...args) => {
      await new Promise<void>((r) => (release = r));
      return echo(...args);
    });
    // The page sent the file, then was reloaded before it heard anything back.
    const id = crypto.randomUUID();
    await upload(new URL(`http://127.0.0.1:${port}/api/jobs/${id}?from=docx&to=pdf`), new File(['hello'], 'a.docx'), new AbortController().signal);
    const after = begin(id);
    await until(() => after.labels.includes('Converting'));
    release();
    expect(await (await after.done).outputs[0]!.blob.text()).toBe('converted hello');
    expect(uploads).toHaveLength(0);
  });

  it('cancelling deletes the file from the server', async () => {
    await startServer(stuck);
    const job = begin();
    await until(() => job.labels.includes('Converting'));
    expect(await readdir(dir)).toEqual([job.id]);
    job.cancel();
    await expect(job.done).rejects.toThrow('Cancelled');
    await until(async () => (await readdir(dir)).length === 0);
  });

  it('explains a failure with the file’s own name, and a retry starts afresh', async () => {
    let fail = true;
    await startServer(async (...args) => {
      if (fail) throw new ConvertError('locked');
      return echo(...args);
    });
    const job = begin();
    await expect(job.done).rejects.toMatchObject({ code: 'locked', message: '“Secret plans.docx” is password-protected.' });
    fail = false;
    expect((await begin(job.id).done).outputs).toHaveLength(1);
  });

  it('sends a password outside the address, and after a refresh manages without it or asks again', async () => {
    const seen: (string | undefined)[] = [];
    await startServer((input, out, job, limits) => (seen.push(job.password), echo(input, out, job, limits)));
    const headers: Record<string, string>[] = [];
    const run = (password: string | undefined, id = crypto.randomUUID()) => runServerJob('unlock', { file: new File(['hello'], 'Bank.pdf'), password }, {
      id, signal: new AbortController().signal, delay: 15, onProgress: () => {},
      upload: async (url, file, signal, _progress, extra) => {
        headers.push(extra);
        const response = await fetch(url, { method: 'PUT', body: await file.arrayBuffer(), signal, headers: { 'Content-Type': 'application/octet-stream', ...extra } });
        expect(String(url)).not.toMatch(/cr%C3|crayon-pass/);
        return { status: response.status, body: await response.json() };
      },
    });
    expect((await run('crayon-pass-नमस्ते')).outputs[0]!.name).toBe('Bank-unlocked.pdf');
    expect(seen).toEqual(['crayon-pass-नमस्ते']);
    await expect(run(undefined)).rejects.toMatchObject({ code: 'password', message: 'The password for “Bank.pdf” is needed again.' });
    // Already on the server when the page was refreshed: no password needed.
    const id = crypto.randomUUID();
    await fetch(`http://127.0.0.1:${port}/api/jobs/${id}?from=pdf&to=pdf`, { method: 'PUT', body: 'hello', headers: { 'Content-Type': 'application/octet-stream', ...headers[0] } });
    expect((await run(undefined, id)).outputs).toHaveLength(1);
  });

  it('waits its turn when the server is full', async () => {
    await startServer(stuck, { maxJobs: 1 });
    const first = begin();
    await until(() => first.labels.includes('Converting'));
    const second = begin();
    await until(() => second.labels.some((l) => l.startsWith('The server is busy')));
    first.cancel();
    await until(() => second.labels.includes('Converting'));
    second.cancel();
  });

  it('refuses a file the server would refuse, before sending it', async () => {
    await startServer(echo, { maxUploadBytes: 3 });
    const job = begin();
    await expect(job.done).rejects.toMatchObject({ code: 'too-large' });
    expect(uploads).toHaveLength(0);
  });

  it('never sends a file to something that is not our server', async () => {
    const { createServer } = await import('node:http');
    const web = createServer((_, res) => res.writeHead(404, { 'Content-Type': 'application/json' }).end('{}'));
    await new Promise<void>((r) => web.listen(0, '127.0.0.1', r));
    vi.stubGlobal('document', { baseURI: `http://127.0.0.1:${(web.address() as { port: number }).port}/` });
    const job = begin();
    await until(() => job.labels.some((l) => l.startsWith('Can’t reach the server')));
    expect(uploads).toHaveLength(0);
    job.cancel();
    web.close();
  });
});
