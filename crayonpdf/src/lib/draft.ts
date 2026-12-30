import { isChanged, type EditPage } from './edit';

/** Edits in progress, one for each file. They're there again whenever the same file is opened. */
export interface Draft {
  key: string;
  file: File;
  pages: EditPage[];
  savedAt: number;
}
export const KEEP_DRAFTS = 5;
const open = async () => (await import('./db')).db;
export const draftKey = (file: File) => `${file.name}|${file.size}|${file.lastModified}`;

/** Newest first. */
export async function loadDrafts(): Promise<Draft[]> {
  try {
    const parts = await (await open()).drafts.toArray();
    return parts.flatMap((part) => {
      // A file and what was done to it are saved apart. One file's edits must never land on another.
      const file = 'file' in part && part;
      const pages = file && parts.find((p) => p.key === file.key && 'pages' in p);
      return file && pages && 'pages' in pages ? [{ key: file.key, file: file.file, pages: pages.pages, savedAt: pages.savedAt }] : [];
    }).sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    return [];
  }
}

export async function draftFor(file: File, pageCount: number): Promise<EditPage[] | null> {
  const found = (await loadDrafts()).find((d) => draftKey(d.file) === draftKey(file));
  return found && found.pages.every((p) => p.src < pageCount) && isChanged(found.pages, pageCount) ? found.pages : null;
}

/** Keeps one file's draft up to date. Best effort: with storage full or blocked, editing still works. */
export class DraftSaver {
  #work: Promise<unknown> | null = null;
  readonly #key: string;
  readonly #file: File;
  constructor(file: File) {
    this.#file = file;
    this.#key = draftKey(file);
  }

  save(pages: EditPage[]) {
    const [key, savedAt] = [this.#key, Date.now()];
    // The file can be large, so it's written once, before the first change.
    this.#work ??= clearOld(key).then(async () => (await open()).drafts.put({ id: `file:${key}`, key, file: this.#file, savedAt }));
    this.#work = this.#work.then(async () => (await open()).drafts.put({ id: `pages:${key}`, key, pages, savedAt })).catch((e) => console.info('Draft not saved:', e));
  }
}

export const clearDraft = (key: string) => open().then((db) => db.drafts.where('key').equals(key).delete()).catch(() => {});

/** Drafts of this file under an earlier name, and the oldest ones once there are many. */
async function clearOld(key: string) {
  const all = await loadDrafts();
  const old = all.filter((d) => d.key !== key).filter((d, i) => draftKey(d.file) === key || i >= KEEP_DRAFTS - 1);
  await Promise.all(old.map((d) => clearDraft(d.key)));
}
