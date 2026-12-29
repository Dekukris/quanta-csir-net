import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pageTexts } from '../../tests/unit/helpers';
import { buildApp } from '../src/app.ts';
import { defaults, readConfig, type Config } from '../src/config.ts';
import { ConvertError, run, type Converter } from '../src/convert.ts';

const fixture = (name: string) => readFileSync(new URL(`../../tests/fixtures/${name}`, import.meta.url));
const has = (command: string) => {
  try {
    execFileSync('which', [command]);
    return true;
  } catch {
    return false;
  }
};

const running: { close(): Promise<unknown>; dir: string }[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const { close, dir } of running.splice(0)) {
    await close();
    await rm(dir, { recursive: true, force: true });
  }
});

async function start(change: Partial<Config> = {}, convert?: Converter) {
  const dir = await mkdtemp(join(tmpdir(), 'crayon-test-'));
  const { app, jobs } = await buildApp({ ...defaults, dataDir: dir, ...change }, { convert, log: false });
  running.push({ close: () => app.close(), dir });
  const url = await app.listen({ port: 0, host: '127.0.0.1' });
  const id = crypto.randomUUID();
  const send = (body: Uint8Array | string, query = 'from=docx&to=pdf', jobId = id, headers = {}) =>
    fetch(`${url}/api/jobs/${jobId}?${query}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', ...headers }, body: body as BodyInit });
  const view = async (jobId = id) => (await fetch(`${url}/api/jobs/${jobId}`)).json() as Promise<{ status?: string; error?: string; ahead?: number }>;
  const settled = async (jobId = id) => {
    let now = await view(jobId);
    while (['waiting', 'running'].includes(now.status!)) {
      await new Promise((r) => setTimeout(r, 30));
      now = await view(jobId);
    }
    return now;
  };
  const result = async (jobId = id) => new Uint8Array(await (await fetch(`${url}/api/jobs/${jobId}/result`)).arrayBuffer());
  return { url, dir, id, jobs, send, view, settled, result };
}

const quick: Converter = async (_input, dir) => {
  await writeFile(join(dir, 'result'), 'converted');
  return join(dir, 'result');
};
const stuck: Converter = (_i, _d, _j, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));

describe('jobs', () => {
  it('takes a file, converts it, and hands back the result', async () => {
    const s = await start({}, quick);
    expect((await s.send('hello')).status).toBe(200);
    expect(await s.settled()).toMatchObject({ status: 'done', size: 9 });
    expect(new TextDecoder().decode(await s.result())).toBe('converted');
    expect(readdirSync(join(s.dir, s.id))).toEqual(['result']); // the upload is already gone
  });

  it('deletes everything on request, even mid-conversion', async () => {
    const s = await start({}, stuck);
    await s.send('hello');
    expect((await s.view()).status).toBe('running');
    expect((await fetch(`${s.url}/api/jobs/${s.id}`, { method: 'DELETE' })).status).toBe(204);
    expect(readdirSync(s.dir)).toEqual([]);
    expect(await s.view()).toEqual({ status: 'gone' });
  });

  it('deletes files within the hour, finished or not', async () => {
    const s = await start({}, async (input, dir, job, limits) => (job.quality === 'low' ? stuck(input, dir, job, limits) : quick(input, dir, job, limits)));
    const other = crypto.randomUUID();
    await s.send('done');
    await s.send('stuck', 'from=docx&to=pdf&quality=low', other);
    await s.settled();
    const now = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: now + 58 * 60_000 });
    await s.jobs.sweep();
    expect(readdirSync(s.dir)).toHaveLength(2);
    vi.setSystemTime(now + 60 * 60_000 - 1000);
    expect((await fetch(`${s.url}/api/jobs/${s.id}/result`)).status).toBe(404); // refused even before the clean-up
    await s.jobs.sweep();
    expect(readdirSync(s.dir)).toEqual([]);
  });

  it('runs a limited number at once and says how many are ahead', async () => {
    const s = await start({ concurrency: 1 }, stuck);
    const ids = [0, 1, 2].map(() => crypto.randomUUID());
    for (const id of ids) await s.send('x', undefined, id);
    expect(await Promise.all(ids.map((id) => s.view(id)))).toEqual([{ status: 'running' }, { status: 'waiting', ahead: 0 }, { status: 'waiting', ahead: 1 }]);
    await fetch(`${s.url}/api/jobs/${ids[0]}`, { method: 'DELETE' });
    await vi.waitFor(async () => expect((await s.view(ids[1])).status).toBe('running'));
  });

  it('treats a repeated upload as the same job', async () => {
    const convert = vi.fn(quick);
    const s = await start({}, convert);
    await s.send('one');
    await s.settled();
    expect(await (await s.send('one')).json()).toMatchObject({ status: 'done' });
    expect(convert).toHaveBeenCalledTimes(1);
  });

  it('refuses files that are too big, bad requests, and guessable ids', async () => {
    const s = await start({ maxUploadBytes: 10, maxStorageBytes: 12 }, stuck);
    expect((await s.send('12345678901')).status).toBe(413);
    expect((await s.send('')).status).toBe(411);
    expect((await s.send('x', 'from=pdf&to=pdf')).status).toBe(400);
    expect((await s.send('x', 'from=exe&to=pdf')).status).toBe(400);
    for (const id of ['1', '..%2f..%2fetc', '00000000-0000-0000-0000-000000000000']) expect((await s.send('x', undefined, id as typeof s.id)).status).toBe(400);
    expect((await s.send('1234567890')).status).toBe(200);
    const full = await s.send('123', undefined, crypto.randomUUID());
    expect([full.status, await full.json()]).toEqual([503, { error: 'busy' }]);
    expect(readdirSync(s.dir)).toEqual([s.id]);
  });

  it('cleans up after an upload that breaks off', async () => {
    const s = await start({}, quick);
    const { request } = await import('node:http');
    const req = request(`${s.url}/api/jobs/${s.id}?from=docx&to=pdf`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': 1000 } });
    req.on('error', () => {});
    req.write('partial');
    await vi.waitFor(async () => expect((await s.view()).status).toBe('uploading'));
    req.destroy();
    await vi.waitFor(async () => expect((await s.view()).status).toBe('gone'));
    expect((await s.send('whole')).status).toBe(200); // and the same job can be sent again
  });

  it('a file sent again while the old one is being deleted is not lost', async () => {
    const s = await start({}, quick);
    for (let i = 0; i < 15; i++) {
      await s.send(`copy ${i}`);
      const [, again] = await Promise.all([fetch(`${s.url}/api/jobs/${s.id}`, { method: 'DELETE' }), s.send('again')]);
      if (again.status === 200 && (await s.settled()).status !== 'gone') expect((await s.settled()).status).toBe('done');
      await fetch(`${s.url}/api/jobs/${s.id}`, { method: 'DELETE' });
      expect(readdirSync(s.dir)).toEqual([]);
    }
  });

  it('limits how fast one address can add jobs', async () => {
    const s = await start({ rateLimit: 2 }, quick);
    const codes = [];
    for (let i = 0; i < 3; i++) codes.push((await s.send('x', undefined, crypto.randomUUID())).status);
    expect(codes).toEqual([200, 200, 429]);
  });

  it('starts with an empty folder', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'crayon-test-'));
    await writeFile(join(dir, 'left-over'), 'x');
    await start({ dataDir: dir }, quick);
    expect(readdirSync(dir)).toEqual([]);
    await rm(dir, { recursive: true });
  });

  it('only lets listed websites in', async () => {
    const s = await start({ allowedOrigins: ['https://good.example'] }, quick);
    const allow = async (origin: string) => (await fetch(`${s.url}/api/health`, { headers: { origin } })).headers.get('access-control-allow-origin');
    expect(await allow('https://good.example')).toBe('https://good.example');
    expect(await allow('https://bad.example')).toBeNull();
  });

  it('keeps feedback in its own folder, and checks the picture is one', async () => {
    const feedbackDir = await mkdtemp(join(tmpdir(), 'crayon-feedback-'));
    const s = await start({ feedbackDir }, quick);
    const post = (body: object) => fetch(`${s.url}/api/feedback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: '1', browser: 'Test', ...body }) }).then((r) => r.status);
    const jpeg = (bytes: Uint8Array) => `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}`;
    expect(await post({ message: 'Lovely <b>app</b>', screenshot: jpeg(fixture('photo.jpg')) })).toBe(204);
    const files = readdirSync(feedbackDir).sort();
    expect(files.map((f) => f.split('.').at(-1))).toEqual(['jpg', 'json']);
    expect(JSON.parse(readFileSync(join(feedbackDir, files[1]!), 'utf8'))).toMatchObject({ message: 'Lovely <b>app</b>', screenshot: files[0] });
    expect(await post({ message: 'x', screenshot: jpeg(fixture('letter.pdf')) })).toBe(400);
    expect(await post({ message: '' })).toBe(400);
    expect(await post({ message: 'x', extra: 'letter.pdf' })).toBe(204); // unknown fields are dropped
    expect(readFileSync(join(feedbackDir, readdirSync(feedbackDir).filter((f) => !files.includes(f))[0]!), 'utf8')).not.toContain('letter.pdf');
    expect(await post({ message: 'one too many' })).toBe(204);
    expect(await post({ message: 'one too many' })).toBe(429);
    await rm(feedbackDir, { recursive: true });
  });

  it('serves settings from a file that can be edited while running', async () => {
    const configFile = join(tmpdir(), `crayon-config-${process.pid}.json`);
    await writeFile(configFile, '{"maintenance":null}');
    const s = await start({ configFile }, quick);
    await writeFile(configFile, '{"maintenance":"Back at 5"}');
    expect(await (await fetch(`${s.url}/config.json`)).json()).toEqual({ maintenance: 'Back at 5' });
    await rm(configFile);
  });

  it('reports a bad setting by name', () => {
    expect(() => readConfig({ MAX_UPLOAD_MB: 'lots' })).toThrow('MAX_UPLOAD_MB');
    expect(readConfig({ MAX_UPLOAD_MB: '5' }).maxUploadBytes).toBe(5 * 1024 * 1024);
  });
});

it('a program that takes too long is stopped, along with anything it started', async () => {
  const marker = join(tmpdir(), `crayon-late-${process.pid}`);
  const going = run('sh', ['-c', `(sleep 1; touch ${marker}) & wait`], { signal: new AbortController().signal, timeoutMs: 100 });
  await expect(going).rejects.toMatchObject(new ConvertError('too-slow'));
  await new Promise((r) => setTimeout(r, 1200));
  expect(existsSync(marker)).toBe(false);
});

const passwordHeader = (password: string) => ({ 'X-PDF-Password': Buffer.from(password).toString('base64') });

it('hands the password to the job and never to the log', async () => {
  const lines: string[] = [];
  const write = vi.spyOn(process.stdout, 'write').mockImplementation((line) => (lines.push(String(line)), true));
  const dir = await mkdtemp(join(tmpdir(), 'crayon-test-'));
  const seen = vi.fn();
  const { app, jobs } = await buildApp({ ...defaults, dataDir: dir }, { convert: async (_i, _d, { password }) => {
    seen(password);
    throw new Error('qpdf broke');
  } });
  const id = crypto.randomUUID();
  const url = `/api/jobs/${id}?from=pdf&to=pdf`;
  const put = (headers: object) => app.inject({ method: 'PUT', url, headers: { 'Content-Type': 'application/octet-stream', ...headers }, payload: Buffer.from('x') });
  for (const bad of ['', 'two\nlines', 'x'.repeat(128)]) expect((await put(passwordHeader(bad))).statusCode).toBe(400);
  expect((await put(passwordHeader('s3cret-पास'))).statusCode).toBe(200);
  await vi.waitFor(() => expect(jobs.view(id)?.status).toBe('failed'));
  await app.close();
  write.mockRestore();
  await rm(dir, { recursive: true });
  expect(seen).toHaveBeenCalledExactlyOnceWith('s3cret-पास');
  expect(lines.join('')).toContain('qpdf broke');
  expect(lines.join('')).not.toMatch(/s3cret|czNjcmV0/);
});

describe.runIf(has('qpdf'))('unlocking with qpdf', () => {
  const lock = async (user: string, owner: string, bits = '256') => {
    const dir = await mkdtemp(join(tmpdir(), 'crayon-lock-'));
    const path = join(dir, 'locked.pdf');
    execFileSync('qpdf', ['--encrypt', user, owner, bits, '--modify=none', '--', new URL('../../tests/fixtures/letter.pdf', import.meta.url).pathname, path]);
    const bytes = readFileSync(path);
    await rm(dir, { recursive: true });
    return bytes;
  };
  const unlock = async (bytes: Uint8Array, password: string) => {
    const s = await start();
    expect((await s.send(bytes, 'from=pdf&to=pdf', s.id, passwordHeader(password))).status).toBe(200);
    return { ...(await s.settled()), bytes: await s.result() };
  };
  const isOpen = async (bytes: Uint8Array) => {
    expect(Buffer.from(bytes).includes('/Encrypt')).toBe(false);
    expect(await pageTexts(new Blob([bytes as Uint8Array<ArrayBuffer>]))).toEqual(['LETTER-PAGE-1', 'LETTER-PAGE-2']);
  };

  it('takes off a password it is given, whatever the alphabet or age', async () => {
    for (const [bytes, password] of [[fixture('locked.pdf'), 'crayon'], [await lock('पासवर्ड', 'boss'), 'पासवर्ड'], [await lock(' two words ', 'boss'), ' two words '], [await lock('open', 'boss'), 'boss']] as const) {
      const result = await unlock(bytes, password);
      expect(result.status).toBe('done');
      await isOpen(result.bytes);
    }
  });

  it('refuses a wrong password, even for a file that opens freely and only restricts editing', async () => {
    expect(await unlock(fixture('locked.pdf'), 'Crayon')).toMatchObject({ status: 'failed', error: 'wrong-password' });
    const restricted = await lock('', 'boss');
    expect(await unlock(restricted, 'guess')).toMatchObject({ status: 'failed', error: 'wrong-password' });
    await isOpen((await unlock(restricted, 'boss')).bytes);
  });

  it('says when there is nothing to unlock, or nothing to read', async () => {
    expect(await unlock(fixture('letter.pdf'), 'x')).toMatchObject({ error: 'not-locked' });
    expect(await unlock(fixture('corrupt.pdf'), 'x')).toMatchObject({ error: 'corrupt' });
    expect(await unlock(fixture('photo.jpg'), 'x')).toMatchObject({ error: 'unsupported' });
  });
});

// The real thing. Skipped where LibreOffice and qpdf aren't installed; the Docker image has both.
describe.runIf(has('soffice') && has('qpdf'))('conversions with LibreOffice', { timeout: 60_000 }, () => {
  const convertFile = async (name: string, query: string) => {
    const s = await start();
    expect((await s.send(fixture(name), query)).status).toBe(200);
    return { ...(await s.settled()), bytes: await s.result() };
  };
  const texts = (bytes: Uint8Array) => pageTexts(new Blob([bytes as Uint8Array<ArrayBuffer>]));

  for (const [name, expected] of [
    ['letter.docx', ['WORD-FIXTURE-TEXT', 'SECOND-PAGE']], ['letter.doc', ['WORD-FIXTURE-TEXT', 'SECOND-PAGE']],
    ['slides.pptx', ['SLIDE-1', 'SLIDE-2', 'SLIDE-3']], ['slides.ppt', ['SLIDE-1', 'SLIDE-2', 'SLIDE-3']],
  ] as const) {
    it(`${name} to PDF keeps its pages and text`, async () => {
      const { status, bytes } = await convertFile(name, `from=${name.split('.')[1]}&to=pdf`);
      expect(status).toBe('done');
      const pages = await texts(bytes);
      expect(pages).toHaveLength(expected.length);
      expected.forEach((text, i) => expect(pages[i]).toContain(text));
    });
  }

  it('lower quality makes a smaller PDF', async () => {
    const [low, high] = await Promise.all(['low', 'original'].map((q) => convertFile('letter.docx', `from=docx&to=pdf&quality=${q}`)));
    expect(low!.bytes.length).toBeLessThan(high!.bytes.length / 2);
  });

  it('PDF to Word and to PowerPoint give real files with the text in them', async () => {
    const [word, slides] = await Promise.all([convertFile('report.pdf', 'from=pdf&to=docx'), convertFile('report.pdf', 'from=pdf&to=pptx')]);
    expect(await (await JSZip.loadAsync(word!.bytes)).file('word/document.xml')!.async('string')).toContain('REPORT');
    expect(Object.keys((await JSZip.loadAsync(slides!.bytes)).files).filter((f) => /slides\/slide\d+\.xml$/.test(f))).toHaveLength(5);
  });

  it.each([
    ['locked.docx', 'from=docx&to=pdf', 'locked'],
    ['locked.pdf', 'from=pdf&to=docx', 'locked'],
    ['corrupt.pdf', 'from=pdf&to=docx', 'corrupt'],
    ['photo.jpg', 'from=docx&to=pdf', 'unsupported'],
    ['letter.docx', 'from=pdf&to=docx', 'unsupported'],
  ])('%s is refused with a reason, never turned into an empty file', async (name, query, error) => {
    expect(await convertFile(name, query)).toMatchObject({ status: 'failed', error });
  });

  it('never follows links in a document to the web or to files on the server', async () => {
    const hits: string[] = [];
    const web = createServer((req, res) => {
      hits.push(req.url!);
      res.setHeader('Content-Type', 'image/jpeg').end(fixture('photo.jpg'));
    });
    await new Promise<void>((r) => web.listen(0, '127.0.0.1', r));
    const s = await start();
    const secret = join(s.dir, '..', `crayon-secret-${process.pid}.jpg`);
    await writeFile(secret, fixture('photo.jpg'));
    const { port } = web.address() as AddressInfo;
    const plain = (await convertFile('linked-template.docx', 'from=docx&to=pdf')).bytes.length;
    for (const url of [`http://127.0.0.1:${port}/x.jpg`, `file://${secret}`]) {
      const zip = await JSZip.loadAsync(fixture('linked-template.docx'));
      const rels = 'word/_rels/document.xml.rels';
      zip.file(rels, (await zip.file(rels)!.async('string')).replace('{{URL}}', url));
      const id = crypto.randomUUID();
      await s.send(await zip.generateAsync({ type: 'uint8array' }), undefined, id);
      expect(await s.settled(id)).toMatchObject({ status: 'done' });
      // The linked photo is 173 KB, so it would show in the size.
      expect((await stat(join(s.dir, id, 'out', 'input.pdf'))).size).toBeLessThan(plain + 20_000);
    }
    expect(hits).toEqual([]);
    web.close();
    await rm(secret);
  });
});
