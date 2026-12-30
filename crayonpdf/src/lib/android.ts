/**
 * The Android app carries this whole site inside it. A web view can't save, share or print by itself, so the app adds
 * window.CrayonApp: android/app/src/main/java/in/zeromoonlabs/crayonpdf/Bridge.java. It exists nowhere else.
 */
export interface AppBridge {
  begin(name: string): string;
  append(id: string, base64: string): boolean;
  save(id: string, type: string): boolean;
  share(ids: string, type: string): boolean;
  open(id: string, type: string): boolean;
  print(id: string, paper: string, landscape: boolean): boolean;
  incoming(): string;
  taken(): void;
  theme(dark: boolean): void;
  landscape(on: boolean): void;
  browse(url: string): void;
  /** Shows a short message. */
  note(what: 'saving' | 'unread' | 'failed'): void;
}
const bridge = (globalThis as { CrayonApp?: AppBridge }).CrayonApp;
export const inApp = !!bridge;
/** The same tools on the web, for the one the app can't run. */
export const WEBSITE = 'https://crayonpdf.zeromoonlabs.in/';

/** A multiple of three, so the pieces' base64 needs no padding in between. */
const PIECE = 3 * 256 * 1024;

const base64 = (piece: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve((reader.result as string).split(',', 2)[1] ?? '');
  reader.onerror = () => reject(reader.error!);
  reader.readAsDataURL(piece);
});

/** Hands a file to the app, which keeps a copy for as long as it's needed. */
async function hand(blob: Blob, name: string) {
  const id = bridge!.begin(name);
  if (!id) throw new Error('No room for the file');
  for (let at = 0; at < blob.size; at += PIECE) {
    if (!bridge!.append(id, await base64(blob.slice(at, at + PIECE)))) throw new Error('No room for the file');
  }
  return id;
}

/** Large enough to take a moment. */
const LARGE = 4 * 1024 * 1024;
const busy = new WeakSet<Blob>();
/** One at a time for each file, so that an impatient second tap doesn't save it twice. The app says how it went. */
async function pass(blob: Blob, name: string, then: (id: string) => unknown) {
  if (busy.has(blob)) return;
  busy.add(blob);
  if (blob.size > LARGE) bridge!.note('saving');
  try {
    then(await hand(blob, name));
  } catch (error) {
    console.info('Handing over a file:', error);
    bridge!.note('failed');
  } finally {
    busy.delete(blob);
  }
}
export const saveInApp = (blob: Blob, name: string) => pass(blob, name, (id) => bridge!.save(id, blob.type));
export const openInApp = (blob: Blob, name: string) => pass(blob, name, (id) => bridge!.open(id, blob.type));

/**
 * Chosen files, copied. What Android hands over is only a pointer to another app's file, and it can stop working before
 * the file is used: a photo from the photo picker did, once. Null if one can't be read.
 */
export async function keepChosen(files: File[]): Promise<File[] | null> {
  try {
    return await Promise.all(files.map(async (f) => new File([await new Response(f.stream()).blob()], f.name, { type: f.type, lastModified: f.lastModified })));
  } catch (error) {
    console.info('Reading a chosen file:', error);
    bridge!.note('unread');
    return null;
  }
}
export const printInApp = async (pdf: Blob, name: string, paper: string, landscape: boolean) => bridge!.print(await hand(pdf, name), paper, landscape);

export async function shareInApp(files: File[]) {
  const ids: string[] = [];
  for (const file of files) ids.push(await hand(file, file.name));
  const types = new Set(files.map((f) => f.type));
  return bridge!.share(JSON.stringify(ids), types.size === 1 ? files[0]!.type : '*/*');
}

/** Files the app was opened with. */
export async function incomingFromApp(): Promise<File[]> {
  const all = JSON.parse(bridge!.incoming()) as { name: string; type: string }[];
  const files = await Promise.all(all.map(async ({ name, type }, i) => {
    const answer = await fetch(`./_in/${i}`);
    if (!answer.ok) throw new Error(`Couldn’t read ${name}`);
    const bytes = await answer.arrayBuffer();
    // Android doesn't say how old it is. A date made from what's in it lets the desk see when it's the same file again.
    const [print] = new Uint32Array(await crypto.subtle.digest('SHA-256', bytes));
    return new File([bytes], name, { type, lastModified: print });
  }));
  bridge!.taken();
  return files;
}

export const turnScreen = (landscape: boolean) => bridge!.landscape(landscape);
export const colourBars = (dark: boolean) => bridge?.theme(dark);
export const openInBrowser = (url: string) => bridge!.browse(url);

/** The phone's back button. True if there was something on top of the page to close. */
function back() {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
    return true;
  }
  const top = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
  if (!top) return false;
  const mayClose = top.dispatchEvent(new Event('cancel', { cancelable: true }));
  // The reader and the editor are pages of their own, so from there back means the page before.
  if (mayClose && 'page' in top.dataset) return false;
  if (mayClose) top.close();
  return true;
}
if (inApp) Object.assign(window, { crayonBack: back });
