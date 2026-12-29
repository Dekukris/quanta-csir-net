import type { EditPage } from './edit';

export interface Draft {
  key: string;
  file: File;
  pages: EditPage[];
}
const open = async () => (await import('./db')).db;

/** The edit that was in progress, if it can be picked up again. */
export async function loadDraft(): Promise<Draft | null> {
  try {
    const db = await open();
    const [file, pages] = [await db.drafts.get('file'), await db.drafts.get('pages')];
    // The keys differ if two tabs were editing at once, and one file's edits must never land on another.
    if (file?.id !== 'file' || pages?.id !== 'pages' || file.key !== pages.key) return null;
    return { key: file.key, file: file.file, pages: pages.pages };
  } catch {
    return null;
  }
}

/** Keeps one draft up to date. Best effort: with storage full or blocked, editing still works. */
export class DraftSaver {
  #saved: Promise<unknown> | null = null;
  readonly #key = crypto.randomUUID();
  readonly #file: File;
  constructor(file: File) {
    this.#file = file;
  }

  save(pages: EditPage[]) {
    const [key, savedAt] = [this.#key, Date.now()];
    // The file can be large, so it's written once, before the first change.
    this.#saved ??= open().then((db) => db.drafts.put({ id: 'file', key, file: this.#file, savedAt }));
    this.#saved = this.#saved.then(async () => (await open()).drafts.put({ id: 'pages', key, pages, savedAt })).catch((e) => console.info('Draft not saved:', e));
  }
}

export const clearDraft = () => open().then((db) => db.drafts.clear()).catch(() => {});
