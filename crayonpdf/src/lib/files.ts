import { inApp, openInApp, saveInApp } from './android';
import { errors, type AppError } from './errors';
import { formatBytes } from './format';

export type FileKind = 'pdf' | 'image' | 'office';

export const ACCEPT: Record<FileKind, string> = {
  pdf: 'application/pdf,.pdf',
  office: '.doc,.docx,.ppt,.pptx',
  image: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
};
const EXTENSIONS: Record<FileKind, RegExp> = { pdf: /\.pdf$/i, office: /\.(docx?|pptx?)$/i, image: /\.(jpe?g|png|webp)$/i };
const EXPECTED: Record<FileKind, string> = { pdf: 'a PDF file', office: 'a Word or PowerPoint file', image: 'a JPG, PNG or WebP image' };

const MB = 1024 * 1024;
/** Whole files are held in memory while they're worked on, so small devices get a lower ceiling. */
export const maxFileSize = () => {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  return (memory <= 4 ? 150 : 500) * MB;
};

export const isKind = (file: File, kind: FileKind) =>
  EXTENSIONS[kind].test(file.name) || ACCEPT[kind].split(',').includes(file.type);

/** Quick checks before any work starts. Contents are checked later, in the worker. */
export function sortFiles(files: File[], kind: FileKind): { good: File[]; problems: AppError[] } {
  const good: File[] = [];
  const problems: AppError[] = [];
  const limit = maxFileSize();
  for (const file of files) {
    if (!isKind(file, kind)) problems.push(errors.unsupported(file.name, EXPECTED[kind]));
    else if (file.size === 0) problems.push(errors.empty(file.name));
    else if (file.size > limit) problems.push(errors.tooLarge(file.name, formatBytes(limit)));
    else good.push(file);
  }
  return { good, problems };
}

export function saveBlob(blob: Blob, name: string) {
  if (inApp) return void saveInApp(blob, name).catch((error) => console.info('Saving:', error));
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser needs the URL until the download has started; a minute is plenty.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function openBlob(blob: Blob, name: string) {
  if (inApp) return void openInApp(blob, name).catch((error) => console.info('Opening:', error));
  // Not revoked: the new tab reads from this URL for as long as it stays open.
  window.open(URL.createObjectURL(blob), '_blank', 'noopener');
}
