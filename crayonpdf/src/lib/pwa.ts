import { registerSW } from 'virtual:pwa-register';
import { createStore } from './store';

const HOUR = 3_600_000;

export const online = createStore(navigator.onLine);
for (const type of ['online', 'offline']) window.addEventListener(type, () => online.set(navigator.onLine));

/** Set when a new version has been downloaded. Calling it switches over, which reloads the page. */
export const update = createStore<(() => void) | null>(null);

interface InstallEvent extends Event {
  prompt(): Promise<unknown>;
}
/** Set when the browser is willing to install the app. */
export const install = createStore<(() => void) | null>(null);
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // offer it in the footer rather than as a pop-up
  install.set(() => {
    install.set(null);
    void (event as InstallEvent).prompt();
  });
});
window.addEventListener('appinstalled', () => install.set(null));

/** Saves the app for offline use. */
export function startServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const switchOver = registerSW({
    onNeedRefresh: () => update.set(() => void switchOver(true)),
    onRegisteredSW: (_url, registration) => {
      if (registration) setInterval(() => navigator.onLine && registration.update().catch(() => {}), HOUR);
    },
    onRegisterError: (error) => console.info('Offline use isn’t available:', error),
  });
}
