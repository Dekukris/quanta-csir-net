import { createStore } from './store';

/**
 * The PDFs that are open, most recently used first. They outlive a refresh, and Android putting the app away, because
 * they're kept in this browser's storage. Several windows (on Android, one for each PDF) share one desk.
 */
export interface DeskDoc {
  id: string;
  name: string;
  size: number;
  usedAt: number;
}
export interface SavedDoc {
  id: string;
  file: File;
  usedAt: number;
  /** Zero-based page last read. */
  page: number;
}
export const desk = createStore<DeskDoc[]>([]);

export const KEEP_DOCS = 8;
export const KEEP_DOC_DAYS = 7;
const KEEP_BYTES = 400 * 1024 * 1024;

const docs = new Map<string, SavedDoc>();
const passwords = new Map<string, string>();
const unlocked = new Map<string, Promise<File>>();
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('crayonpdf-desk');

const show = () => desk.set([...docs.values()].sort((a, b) => b.usedAt - a.usedAt).map(({ id, file, usedAt }) => ({ id, name: file.name, size: file.size, usedAt })));
let writes: Promise<unknown> = Promise.resolve();
/** Best effort and in order: with storage full or blocked, files are still open until the page closes. */
const save = (write: (table: (typeof import('./db'))['db']['desk']) => Promise<unknown>) =>
  (writes = writes.then(async () => write((await import('./db')).db.desk)).catch((e) => console.info('Open files not saved:', e)));
const saveAndTell = (write: Parameters<typeof save>[0]) => void save(write).then(() => channel?.postMessage('changed'));

/** What to put away so the desk stays small. The newest always stays. */
export function planTidy(all: { id: string; size: number; usedAt: number }[], now: number): string[] {
  let bytes = 0;
  return [...all].sort((a, b) => b.usedAt - a.usedAt)
    .filter((d, i) => (bytes += d.size) && i > 0 && (i >= KEEP_DOCS || bytes > KEEP_BYTES || d.usedAt < now - KEEP_DOC_DAYS * 86_400_000))
    .map((d) => d.id);
}

let lastUse = 0;
/** Later than any before, so that files opened together keep their order. */
const nowUsed = () => (lastUse = Math.max(Date.now(), lastUse + 1));

/** Put a PDF on the desk. The same file isn't added twice. */
export function openDoc(file: File): string {
  const known = [...docs.values()].find(({ file: f }) => f === file || (f.name === file.name && f.size === file.size && f.lastModified === file.lastModified));
  const doc: SavedDoc = known ? { ...known, usedAt: nowUsed() } : { id: crypto.randomUUID().slice(0, 8), file, usedAt: nowUsed(), page: 0 };
  docs.set(doc.id, doc);
  const old = planTidy([...docs.values()].map((d) => ({ id: d.id, size: d.file.size, usedAt: d.usedAt })), Date.now());
  old.forEach((id) => docs.delete(id));
  show();
  saveAndTell(async (table) => {
    await table.put(doc);
    await table.bulkDelete(old);
  });
  return doc.id;
}

export function closeDoc(id: string) {
  docs.delete(id);
  passwords.delete(id);
  unlocked.delete(id);
  show();
  saveAndTell((table) => table.delete(id));
}

/** The file and the page it was left at, or null if it has been closed. */
export async function findDoc(id: string): Promise<SavedDoc | null> {
  if (!docs.has(id)) await restoreDesk();
  return docs.get(id) ?? null;
}

export function rememberPage(id: string, page: number) {
  const doc = docs.get(id);
  if (!doc || doc.page === page) return;
  docs.set(id, { ...doc, page });
  void save((table) => table.update(id, { page }));
}

/** Kept in memory only, so switching between files doesn't ask again. */
export const docPassword = { get: (id: string) => passwords.get(id), set: (id: string, password: string) => void passwords.set(id, password) };

/** The file as other tools need it: if it was opened with a password, a copy without one. Copies live in memory only. */
export async function fileForTools(id: string): Promise<{ file: File; unlocked: boolean } | null> {
  const doc = await findDoc(id);
  const password = passwords.get(id);
  if (!doc || !password) return doc && { file: doc.file, unlocked: false };
  let copy = unlocked.get(id);
  if (!copy) unlocked.set(id, (copy = import('./jobs').then(({ unlockHere }) => unlockHere(doc.file, password))));
  try {
    return { file: await copy, unlocked: true };
  } catch {
    unlocked.delete(id);
    return { file: doc.file, unlocked: false }; // the tool will say what's wrong with it
  }
}

/** Read the desk from storage: at the start, and when another window has changed it. */
export function restoreDesk() {
  return save(async (table) => {
    const saved = await table.toArray();
    const old = planTidy(saved.map((d) => ({ id: d.id, size: d.file.size, usedAt: d.usedAt })), Date.now());
    const kept = saved.filter((d) => !old.includes(d.id));
    docs.clear();
    kept.forEach((d) => docs.set(d.id, d));
    if (old.length) await table.bulkDelete(old);
    show();
  });
}
if (channel) channel.onmessage = () => void restoreDesk();
