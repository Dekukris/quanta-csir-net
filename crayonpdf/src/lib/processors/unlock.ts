import type { QpdfInstance } from '@neslinesli93/qpdf-wasm';
import { errors } from '../errors';
import { baseName } from '../format';
import type { JobMap, JobResult, OnProgress } from '../types';

/** Starts a fresh qpdf. */
export type LoadQpdf = () => Promise<QpdfInstance & { FS: { writeFile(path: string, data: Uint8Array | string): void } }>;

/**
 * Remove a PDF's password and restrictions, given a password that opens it. It's tried exactly as typed, once.
 * A file that opens freely but restricts editing needs its owner's password: qpdf could strip those limits
 * without one, and this must not.
 */
export async function unlockPdf({ file, password }: JobMap['unlock'], onProgress: OnProgress, load: LoadQpdf): Promise<JobResult> {
  if (!password) throw errors.passwordAgain(file.name);
  onProgress(0, `Unlocking ${file.name}`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const content = new TextDecoder('latin1').decode(bytes);
  if (!content.slice(0, 1024).includes('%PDF-')) throw errors.unsupported(file.name, 'a PDF file');
  // qpdf answers with exit codes. Each run gets a fresh copy of it.
  const qpdf = async (...args: string[]) => {
    const program = await load();
    program.FS.writeFile('/in.pdf', bytes);
    program.FS.writeFile('/password', `${password}\n`);
    return { exit: program.callMain(['--password-file=/password', ...args]), program };
  };
  // The entry that says how a PDF is locked is always readable. qpdf's own check fails without the password.
  const locked = /\/Encrypt\s*(<<|\d+\s+\d+\s+R)/.test(content);
  // Only 3 means "locked, and this password opened it".
  if (locked && (await qpdf('--requires-password', '/in.pdf')).exit !== 3) throw errors.wrongPassword(file.name);
  const { exit, program } = await qpdf('--decrypt', '--warning-exit-0', '/in.pdf', '/out.pdf');
  if (exit !== 0) throw errors.corrupt(file.name);
  if (!locked) throw errors.notLocked(file.name);
  const pdf = program.FS.readFile('/out.pdf') as Uint8Array<ArrayBuffer>;
  return { outputs: [{ name: `${baseName(file.name)}-unlocked.pdf`, blob: new Blob([pdf], { type: 'application/pdf' }) }], notes: [] };
}
