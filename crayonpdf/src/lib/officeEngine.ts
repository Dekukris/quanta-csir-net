import { AppError, errors } from './errors';
import { baseName } from './format';
import { PDF_IMAGES } from './quality';
import type { JobMap, JobResult, OnProgress } from './types';

const LIMIT = 4 * 60_000;
type Message =
  | { type: 'progress'; done: number; label: string }
  | { type: 'done'; pdf: Uint8Array<ArrayBuffer> }
  | { type: 'error'; code: string; detail: string };

/** Look at the contents rather than trusting the name, and catch password-protected files before the long part. */
async function check(file: File) {
  if (file.size === 0) throw errors.empty(file.name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...head: number[]) => head.every((b, i) => bytes[i] === b);
  const isOle = starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
  if (!isOle && !starts(0x50, 0x4b, 3, 4)) throw errors.unsupported(file.name, 'a Word or PowerPoint file');
  // A password turns a modern Office file into an old-style container holding one encrypted lump.
  if (isOle && new TextDecoder('latin1').decode(bytes).includes([...'EncryptedPackage'].join('\0'))) throw errors.locked(file.name);
}

export function pdfOptions(quality: JobMap['officeToPdf']['quality']) {
  const pictures = PDF_IMAGES[quality];
  const flag = (value: boolean) => ({ type: 'boolean', value: String(value) });
  const number = (value: number) => ({ type: 'long', value: String(value) });
  return pictures
    ? { UseLosslessCompression: flag(false), Quality: number(Math.round(pictures.quality * 100)), ReduceImageResolution: flag(true), MaxImageResolution: number(pictures.dpi) }
    : { UseLosslessCompression: flag(true), ReduceImageResolution: flag(false) };
}

/** Convert a Word or PowerPoint file with LibreOffice, in a worker of its own. scripts/office-engine.mjs builds the engine. */
export async function officeToPdf(
  { file, quality }: JobMap['officeToPdf'], signal: AbortSignal, onProgress: OnProgress,
  start = () => new Worker(new URL('office/worker.js', document.baseURI)), limit = LIMIT,
): Promise<JobResult> {
  await check(file);
  signal.throwIfAborted();
  const worker = start();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort = () => {};
  try {
    const pdf = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener('abort', onAbort);
      worker.onerror = (event) => {
        console.info('Office converter:', event.message);
        reject(problem('offline', file.name));
      };
      worker.onmessage = ({ data }: MessageEvent<Message>) => {
        if (data.type === 'done') return resolve(data.pdf);
        if (data.type === 'error') {
          console.info('Office converter:', data.code, data.detail);
          return reject(problem(data.code, file.name));
        }
        onProgress(data.done, data.label);
        // Downloading may take as long as it takes. Converting may not.
        if (data.label === 'Converting') timer = setTimeout(() => reject(problem('too-slow', file.name)), limit);
      };
      worker.postMessage({ file, extension: /\.(\w+)$/.exec(file.name)?.[1]?.toLowerCase() ?? 'docx', options: pdfOptions(quality) });
    });
    return { outputs: [{ name: `${baseName(file.name)}.pdf`, blob: new Blob([pdf], { type: 'application/pdf' }) }], notes: [] };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
    worker.terminate();
  }
}

function problem(code: string, name: string): AppError {
  switch (code) {
    case 'offline': return new AppError('unknown', 'The converter couldn’t be downloaded.', 'It’s needed once, about 64 MB. Check your connection, then try again. What’s already downloaded is kept.');
    case 'old-browser': return new AppError('unsupported', 'This browser can’t run the Office converter.', 'Reload the page once. If that doesn’t help, update the browser, or use Chrome, Edge or Firefox on a computer.');
    case 'corrupt': return errors.corrupt(name);
    case 'too-slow': return new AppError('unknown', `“${name}” is taking too long.`, 'Try a shorter file, or close other tabs first.');
    default: return new AppError('unknown', `“${name}” couldn’t be converted.`, 'The device may be short of memory. Close other tabs and try again, or use a computer.');
  }
}
