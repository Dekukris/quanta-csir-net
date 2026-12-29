import { config } from './config';
import { plural } from './format';
import { onBatchFinished, onScreen, type QueueJob } from './queue';
import { createStore, prefs } from './store';

export interface Toast {
  id: string;
  jobIds: string[];
  title: string;
  detail: string;
  failed: boolean;
  /** The tool's own screen is open, and already says how the job went. */
  seen: boolean;
}
export const toast = createStore<Toast | null>(null);

/** Whether to offer notifications. Only ever after a job has finished, never on arrival. */
export const shouldAsk = () =>
  config.get().flags.notifications && 'Notification' in window && Notification.permission === 'default' && prefs.get('notifyAsked') !== 'yes';
export async function answerAsk(yes: boolean) {
  prefs.set('notifyAsked', 'yes');
  if (yes) await Notification.requestPermission();
}

export function startNotifying() {
  return onBatchFinished((jobs) => {
    const good = jobs.filter((j) => j.status === 'done');
    const seen = jobs.every((j) => onScreen.has(j.id));
    const first = (good[0] ?? jobs[0])!;
    const files = good.reduce((sum, j) => sum + (j.count ?? 0), 0);
    const failed = good.length === 0;
    if (failed && seen && !document.hidden) return; // the screen already shows what went wrong
    const next: Toast = {
      id: crypto.randomUUID(),
      jobIds: good.map((j) => j.id),
      title: failed ? 'That didn’t work' : files === 1 ? 'Done' : `Done: ${plural(files, 'file')}`,
      detail: jobs.length > 1 ? `${first.label} and ${jobs.length - 1} more` : first.label,
      failed,
      seen,
    };
    toast.set(next);
    if (document.hidden) void showNotification(next, jobs);
  });
}

async function showNotification({ failed, detail, id }: Toast, jobs: QueueJob[]) {
  if (!config.get().flags.notifications || !('Notification' in window) || Notification.permission !== 'granted') return;
  const title = failed ? 'A job didn’t finish' : jobs.length > 1 ? 'Your files are ready' : 'Your file is ready';
  const options = { body: detail, icon: './icon-192.png', tag: id };
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  // Android only allows notifications that come from the service worker.
  if (registration?.active) return registration.showNotification(title, options);
  const shown = new Notification(title, options);
  shown.onclick = () => {
    window.focus();
    shown.close();
  };
}
