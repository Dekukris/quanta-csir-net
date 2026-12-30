import { inApp, incomingFromApp } from './android';
import { openDoc, restoreDesk } from './desk';
import { isKind } from './files';
import { tray } from './store';

interface LaunchQueue {
  setConsumer(consumer: (launch: { files?: { getFile(): Promise<File> }[] }) => void): void;
}

/** Files the installed app was opened with: shared from another app, or through "Open with". See the manifest in vite.config.ts. */
async function incoming(how: string): Promise<File[]> {
  if (inApp) return incomingFromApp();
  if (how === '?shared') {
    const cache = await caches.open('crayonpdf-shared');
    const files = await Promise.all((await cache.keys()).map(async (key) => {
      const saved = (await cache.match(key))!;
      return new File([await saved.blob()], decodeURIComponent(saved.headers.get('X-Name') ?? 'shared.pdf'), { type: saved.headers.get('Content-Type') ?? '' });
    }));
    await caches.delete('crayonpdf-shared');
    return files;
  }
  const { launchQueue } = window as { launchQueue?: LaunchQueue };
  if (how !== '?open' || !launchQueue) return [];
  return new Promise((resolve, reject) => {
    setTimeout(() => resolve([]), 5000); // On a reload nothing arrives.
    launchQueue.setConsumer(({ files = [] }) => void Promise.all(files.map((f) => f.getFile())).then(resolve, reject));
  });
}

/** Runs before the first screen. PDFs go straight to the reader, the first one in front; anything else waits for a tool on the home screen. */
export async function takeIncoming() {
  const how = window.location.search;
  if (!inApp && how !== '?shared' && how !== '?open') return;
  const files = await incoming(how).catch((error) => {
    console.info('Opening files:', error);
    return [];
  });
  if (inApp && files.length === 0) return; // opened from its icon
  const read = files.length > 0 && files.every((f) => isKind(f, 'pdf') && f.size > 0);
  if (!read) tray.set(files);
  if (read) await restoreDesk(); // so that a file that's already open goes back to the page it was left at
  // The last one opened ends up in front.
  const front = read ? files.toReversed().map(openDoc).at(-1) : null;
  window.history.replaceState(null, '', `${window.location.pathname}${front ? `#/view/${front}` : ''}`);
}
