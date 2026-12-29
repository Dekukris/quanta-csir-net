import { isKind } from './files';
import { tray } from './store';

interface LaunchQueue {
  setConsumer(consumer: (launch: { files?: { getFile(): Promise<File> }[] }) => void): void;
}

/** Files the installed app was opened with: shared from another app, or through "Open with". See the manifest in vite.config.ts. */
async function incoming(how: string): Promise<File[]> {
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

/** Runs before the first screen. A single PDF goes straight to the reader; anything else waits for a tool on the home screen. */
export async function takeIncoming() {
  const how = window.location.search;
  if (how !== '?shared' && how !== '?open') return;
  const files = await incoming(how).catch((error) => {
    console.info('Opening files:', error);
    return [];
  });
  tray.set(files);
  const read = files.length === 1 && isKind(files[0]!, 'pdf');
  window.history.replaceState(null, '', `${window.location.pathname}${read ? '#/view' : ''}`);
}
