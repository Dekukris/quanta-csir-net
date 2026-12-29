import { AppError, errors } from './errors';
import { baseName, formatBytes } from './format';
import { findServer, serverUrl } from './server';
import type { JobMap, JobResult, ServerKind } from './types';

type Progress = (done: number | null, label: string) => void;
type Upload = (url: URL, file: File, signal: AbortSignal, onProgress: (done: number) => void, headers: Record<string, string>) => Promise<Answer>;
interface Answer {
  status: number;
  body: { status?: string; ahead?: number; error?: string } | null;
}

/** Something that should sort itself out: no connection, a server restart, a full server. */
class NotNow extends Error {}
const UNREACHABLE = 'Can’t reach the server. It will carry on by itself when it’s back.';
const BUSY = 'The server is busy. It will carry on by itself soon.';

const jobUrl = (id: string, rest = '') => serverUrl(`jobs/${id}${rest}`);

/** Delete a job's files from the server now, rather than when their hour is up. */
export const discard = (id: string) => fetch(jobUrl(id), { method: 'DELETE', keepalive: true }).catch(() => {});

/**
 * Convert a file on the server. Safe to call again with the same id after a refresh: it picks up wherever the
 * server got to, and sends the file again only if the server no longer has it.
 */
export async function runServerJob(
  kind: ServerKind,
  payload: JobMap[ServerKind],
  { id, signal, onProgress, upload = sendFile, delay = 1000 }: { id: string; signal: AbortSignal; onProgress: Progress; upload?: Upload; delay?: number },
): Promise<JobResult> {
  signal.throwIfAborted();
  const onAbort = () => void discard(id);
  signal.addEventListener('abort', onAbort);
  try {
    for (let misses = 0; ; misses++) {
      try {
        return await attempt(id, plan(kind, payload), signal, (done, label) => {
          if (done === null) misses = 0; // the server has the file, so go back to checking often
          onProgress(done, label);
        }, upload, delay);
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof NotNow)) throw error;
        onProgress(null, navigator.onLine === false ? 'You’re offline. This will carry on when you’re back.' : error.message);
        await pause(Math.min(delay * 2 ** misses, 30 * delay), signal);
      }
    }
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

interface Plan {
  file: File;
  query: Record<string, string>;
  name: string;
  type: string;
  /** Shown while the server works. */
  doing?: string;
  /** Asked for only when the file has to be sent. */
  headers?: () => Record<string, string>;
}
/** The file's name stays on this device. The server only needs to know what kind of file it is. */
function plan(kind: ServerKind, payload: JobMap[ServerKind]): Plan {
  const { file } = payload;
  if (kind === 'unlock') {
    const { password } = payload as JobMap['unlock'];
    return {
      file, query: { from: 'pdf', to: 'pdf' }, name: `${baseName(file.name)}-unlocked.pdf`, type: 'application/pdf', doing: 'Unlocking',
      headers: () => {
        if (!password) throw new AppError('password', `The password for “${file.name}” is needed again.`, 'It’s never saved, so a refresh forgets it. Open Unlock PDF, then add the file and password again.');
        return { 'X-PDF-Password': btoa(String.fromCharCode(...new TextEncoder().encode(password))) };
      },
    };
  }
  if (kind === 'pdfToOffice') {
    const { format } = payload as JobMap['pdfToOffice'];
    return { file, query: { from: 'pdf', to: format }, name: `${baseName(file.name)}.${format}`, type: TYPES[format] };
  }
  const from = /\.(\w+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
  return { file, query: { from, to: 'pdf', quality: (payload as JobMap['officeToPdf']).quality }, name: `${baseName(file.name)}.pdf`, type: 'application/pdf' };
}
const TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

async function attempt(id: string, { file, query, name, type, doing = 'Converting', headers = () => ({}) }: Plan, signal: AbortSignal, onProgress: Progress, upload: Upload, delay: number): Promise<JobResult> {
  let now = await ask(jobUrl(id), signal);
  if (now.body?.status === 'gone') {
    const extra = headers();
    // Make sure it really is our server before sending anyone's file to it.
    const server = await findServer(signal);
    if (!server) throw new NotNow(UNREACHABLE);
    if (file.size > server.maxUploadBytes) throw tooLarge(file, formatBytes(server.maxUploadBytes));
    onProgress(0, 'Sending the file');
    const url = jobUrl(id);
    url.search = new URLSearchParams(query).toString();
    now = await upload(url, file, signal, (done) => onProgress(done * 0.5, 'Sending the file'), extra);
    if (now.status === 413) throw tooLarge(file, 'the server’s limit');
  }
  for (;;) {
    if (now.status === 429 || now.status === 503) throw new NotNow(BUSY);
    if (now.status !== 200 && now.status !== 400) throw new NotNow(UNREACHABLE);
    if (now.status === 400) throw explain('failed', file.name);
    const { status, ahead = 0, error } = now.body ?? {};
    if (status === 'done') break;
    if (status === 'failed') {
      await discard(id); // so that trying again really does start again
      throw explain(error, file.name);
    }
    onProgress(null, status === 'waiting' ? (ahead ? `${ahead} ahead of you on the server` : 'Next in line on the server') : doing);
    await pause(delay, signal);
    now = await ask(jobUrl(id), signal);
    // Its hour ran out, or the server restarted. Start over with our own copy of the file.
    if (now.body?.status === 'gone') throw new NotNow('The server restarted. Sending the file again.');
  }
  onProgress(0.95, 'Getting the result');
  const blob = await network(async () => {
    const response = await fetch(jobUrl(id, '/result'), { signal });
    if (!response.ok) throw new Error(`${response.status}`);
    return new Blob([await response.arrayBuffer()], { type });
  });
  void discard(id);
  return { outputs: [{ name, blob }], notes: [] };
}

const network = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch {
    throw new NotNow(UNREACHABLE);
  }
};
const ask = (url: URL, signal: AbortSignal) =>
  network(async (): Promise<Answer> => {
    const response = await fetch(url, { signal, cache: 'no-store' });
    return { status: response.status, body: (await response.json()) as Answer['body'] }; // not JSON means it isn't our server
  });

/** XMLHttpRequest, because fetch can't report how much has been sent. */
const sendFile: Upload = (url, file, signal, onProgress, headers) =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const stop = () => request.abort();
    signal.addEventListener('abort', stop);
    request.open('PUT', url);
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    request.onloadend = () => {
      signal.removeEventListener('abort', stop);
      try {
        resolve({ status: request.status, body: JSON.parse(request.responseText) });
      } catch {
        reject(new NotNow(UNREACHABLE));
      }
    };
    request.send(file);
  });

/** Wait, but not a moment longer than it takes to get back online. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      globalThis.removeEventListener?.('online', done);
      if (signal.aborted) reject(signal.reason);
      else resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
    globalThis.addEventListener?.('online', done);
  });
}

const tooLarge = (file: File, limit: string) =>
  new AppError('too-large', `“${file.name}” is larger than ${limit}, the most the server takes.`, 'Make the file smaller, or split it, then try again.');

function explain(code: string | undefined, name: string): AppError {
  if (code === 'locked') return errors.locked(name);
  if (code === 'wrong-password') return errors.wrongPassword(name);
  if (code === 'not-locked') return errors.notLocked(name);
  if (code === 'corrupt') return errors.corrupt(name);
  if (code === 'unsupported') {
    return new AppError('unsupported', `What’s inside “${name}” doesn’t match its file type.`, 'Open it in the app that made it, save a new copy, then try that.');
  }
  if (code === 'too-slow') return new AppError('unknown', `“${name}” took too long to convert.`, 'Split it into smaller files, then convert those.');
  return new AppError('unknown', `“${name}” couldn’t be converted.`, 'Open it in the app that made it, save a new copy, then try that.');
}
