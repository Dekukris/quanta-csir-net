import { errors } from '../errors';
import { baseName } from '../format';
import type { JobMap, JobResult, OnProgress } from '../types';
import type { LoadQpdf } from './unlock';

/** The longest password a PDF can have, in bytes. */
export const MAX_PASSWORD = 127;

/** Lock a PDF so that it only opens with this password, with 256-bit AES. */
export async function protectPdf({ file, password }: JobMap['protect'], onProgress: OnProgress, load: LoadQpdf): Promise<JobResult> {
  if (!password) throw errors.passwordAgain(file.name, 'Protect PDF');
  onProgress(0, `Locking ${file.name}`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const content = new TextDecoder('latin1').decode(bytes);
  if (!content.slice(0, 1024).includes('%PDF-')) throw errors.unsupported(file.name, 'a PDF file');
  // Locking again would first strip what's there, and that takes the password it has now.
  if (/\/Encrypt\s*(<<|\d+\s+\d+\s+R)/.test(content)) throw errors.locked(file.name);
  const program = await load();
  program.FS.writeFile('/in.pdf', bytes);
  // One argument on each line, so a password can hold anything that can be typed. The same one opens and unlocks it.
  program.FS.writeFile('/args', ['--encrypt', `--user-password=${password}`, `--owner-password=${password}`, '--bits=256', '--', '--warning-exit-0', '/in.pdf', '/out.pdf'].join('\n'));
  if (program.callMain(['@/args']) !== 0) throw errors.corrupt(file.name);
  const pdf = program.FS.readFile('/out.pdf') as Uint8Array<ArrayBuffer>;
  return { outputs: [{ name: `${baseName(file.name)}-protected.pdf`, blob: new Blob([pdf], { type: 'application/pdf' }) }], notes: [] };
}
