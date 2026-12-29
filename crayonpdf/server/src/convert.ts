import { spawn } from 'node:child_process';
import { mkdir, open, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const OFFICE = ['docx', 'doc', 'pptx', 'ppt'] as const;
export const QUALITIES = ['low', 'medium', 'high', 'original'] as const;
export type Format = (typeof OFFICE)[number] | 'pdf';
export type Quality = (typeof QUALITIES)[number];
export interface Conversion {
  from: Format;
  to: Format;
  quality: Quality;
}

/** Codes only: the app turns these into words, so all the wording lives in one place. */
export type FailCode = 'locked' | 'corrupt' | 'unsupported' | 'too-slow' | 'failed';
export class ConvertError extends Error {
  readonly code: FailCode;
  constructor(code: FailCode, detail = '') {
    super(`${code} ${detail}`.trim());
    this.code = code;
  }
}

export const canConvert = ({ from, to }: Pick<Conversion, 'from' | 'to'>) =>
  from === 'pdf' ? to === 'docx' || to === 'pptx' : to === 'pdf';

export type Converter = (input: string, dir: string, job: Conversion, limits: { signal: AbortSignal; timeoutMs: number }) => Promise<string>;

// Keep in step with PDF_IMAGES in the app's src/lib/quality.ts.
const PICTURES: Record<Quality, { dpi: number; jpeg: number } | null> = {
  low: { dpi: 96, jpeg: 40 },
  medium: { dpi: 150, jpeg: 62 },
  high: { dpi: 220, jpeg: 80 },
  original: null,
};

/** Convert `input` and return the path of the result. */
export const convert: Converter = async (input, dir, { from, to, quality }, limits) => {
  await checkContents(input, from);
  let source = input;
  const filters: string[] = [];
  if (from === 'pdf') {
    source = await preparePdf(input, dir, limits);
    // Without naming the filter, LibreOffice opens every PDF as a drawing.
    filters.push(`--infilter=${to === 'docx' ? 'writer' : 'impress'}_pdf_import`);
  }
  const profile = join(dir, 'profile');
  await mkdir(join(profile, 'user'), { recursive: true });
  await writeFile(join(profile, 'user', 'registrymodifications.xcu'), PROFILE);
  const { output } = await run('soffice', [
    `-env:UserInstallation=${pathToFileURL(profile)}`,
    '--headless', '--norestore', '--nologo', '--nodefault', '--nofirststartwizard',
    ...filters,
    '--convert-to', outputFilter(from, to, quality),
    '--outdir', join(dir, 'out'),
    source,
  ], limits);
  // LibreOffice exits with 0 even when it couldn't load the file. Only a real result counts.
  const result = join(dir, 'out', `input.${to}`);
  const size = await stat(result).then((s) => s.size, () => 0);
  if (size > 0) return result;
  if (/could not be loaded/i.test(output)) throw new ConvertError('corrupt', output);
  throw new ConvertError('failed', output);
};

function outputFilter(from: Format, to: Format, quality: Quality) {
  if (to === 'docx') return 'docx:MS Word 2007 XML';
  if (to === 'pptx') return 'pptx:Impress MS PowerPoint 2007 XML';
  const app = from.startsWith('doc') ? 'writer' : 'impress';
  const pictures = PICTURES[quality];
  const options = pictures
    ? {
        UseLosslessCompression: { type: 'boolean', value: 'false' },
        Quality: { type: 'long', value: String(pictures.jpeg) },
        ReduceImageResolution: { type: 'boolean', value: 'true' },
        MaxImageResolution: { type: 'long', value: String(pictures.dpi) },
      }
    : { UseLosslessCompression: { type: 'boolean', value: 'true' }, ReduceImageResolution: { type: 'boolean', value: 'false' } };
  return `pdf:${app}_pdf_Export:${JSON.stringify(options)}`;
}

/** Look at the first bytes rather than trusting the name, and catch password-protected Office files early. */
async function checkContents(path: string, from: Format) {
  const file = await open(path);
  const head = Buffer.alloc(1024);
  const { bytesRead } = await file.read(head, 0, head.length, 0).finally(() => file.close());
  const start = head.subarray(0, bytesRead);
  if (from === 'pdf') {
    if (!start.includes('%PDF-')) throw new ConvertError('unsupported');
    return;
  }
  const isZip = start.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]));
  const isOle = start.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  if (!isZip && !isOle) throw new ConvertError('unsupported');
  // A password turns a modern Office file into an old-style container holding one encrypted lump.
  if (isOle && (await readFile(path)).includes(Buffer.from('EncryptedPackage', 'utf16le'))) throw new ConvertError('locked');
}

/** LibreOffice turns a damaged PDF into an empty document and calls it a success, so qpdf checks and repairs it first. */
async function preparePdf(input: string, dir: string, limits: Parameters<Converter>[3]): Promise<string> {
  const repaired = join(dir, 'repaired');
  await mkdir(repaired);
  const { exit } = await run('qpdf', ['--requires-password', input], limits);
  if (exit === 0) throw new ConvertError('locked');
  const target = join(repaired, 'input.pdf');
  const { exit: failed, output } = await run('qpdf', ['--warning-exit-0', input, target], limits);
  if (failed) throw new ConvertError('corrupt', output);
  return target;
}

export function run(command: string, args: string[], { signal, timeoutMs }: { signal: AbortSignal; timeoutMs: number }) {
  return new Promise<{ exit: number | null; output: string }>((resolve, reject) => {
    signal.throwIfAborted();
    // Its own process group, because soffice is a script that starts the real program.
    const child = spawn(command, args, {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: '/tmp', LANG: 'C.UTF-8' },
    });
    let output = '';
    let late = false;
    const collect = (chunk: Buffer) => {
      if (output.length < 4000) output += chunk;
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    const kill = () => {
      try {
        process.kill(-child.pid!, 'SIGKILL');
      } catch {
        // already gone
      }
    };
    const timer = setTimeout(() => {
      late = true;
      kill();
    }, timeoutMs);
    signal.addEventListener('abort', kill);
    const settle = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', kill);
    };
    child.on('error', (error) => {
      settle();
      reject(error);
    });
    child.on('close', (exit) => {
      settle();
      if (signal.aborted) reject(signal.reason);
      else if (late) reject(new ConvertError('too-slow'));
      else resolve({ exit, output });
    });
  });
}

const setting = (path: string, name: string, value: string | number | boolean) =>
  `<item oor:path="/org.openoffice.${path}"><prop oor:name="${name}" oor:op="fuse"><value>${value}</value></prop></item>`;
/**
 * Uploaded documents are untrusted. No macros, and no following links to other files or websites; as a second
 * barrier, web requests are sent to a proxy that doesn't exist.
 */
const PROFILE = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
${[
  setting('Office.Common/Security/Scripting', 'DisableMacrosExecution', true),
  setting('Office.Common/Security/Scripting', 'MacroSecurityLevel', 3),
  setting('Office.Common/Security/Scripting', 'BlockUntrustedRefererLinks', true),
  setting('Office.Common/Security/Scripting', 'DisableActiveContent', true),
  setting('Office.Writer/Content/Update', 'Link', 0),
  setting('Inet/Settings', 'ooInetProxyType', 2),
  setting('Inet/Settings', 'ooInetHTTPProxyName', '127.0.0.1'),
  setting('Inet/Settings', 'ooInetHTTPProxyPort', 9),
  setting('Inet/Settings', 'ooInetHTTPSProxyName', '127.0.0.1'),
  setting('Inet/Settings', 'ooInetHTTPSProxyPort', 9),
  setting('Inet/Settings', 'ooInetNoProxy', ''),
].join('\n')}
</oor:items>`;
