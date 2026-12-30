import { registerSW } from 'virtual:pwa-register';
import { inApp } from './android';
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

/** On Android, only a real app can be in the "Open with" list. This is true where that app would help and isn't already the one showing this page. */
export const offerAndroidApp = /Android/.test(navigator.userAgent) && !insideAndroidApp();

function insideAndroidApp() {
  if (inApp) return true;
  try {
    // Up to 0.13.0 the app only showed the site in the phone's browser.
    if (/^android-app:\/\/(in\.zeromoonlabs|dev\.pages)\.crayonpdf/.test(document.referrer)) sessionStorage.setItem('androidApp', 'yes');
    return sessionStorage.getItem('androidApp') === 'yes';
  } catch {
    return false; // storage is blocked
  }
}

/** Whether the Android app is on this phone too. Only some browsers can tell. */
export async function hasAndroidApp(): Promise<boolean> {
  const ask = (navigator as { getInstalledRelatedApps?: () => Promise<{ platform: string }[]> }).getInstalledRelatedApps;
  try {
    return !!(await ask?.call(navigator))?.some((app) => app.platform === 'play');
  } catch {
    return false;
  }
}

/** Saves the app for offline use. */
export function startServiceWorker() {
  if (inApp || !('serviceWorker' in navigator)) return; // the app has every file already
  const switchOver = registerSW({
    onNeedRefresh: () => update.set(() => void switchOver(true)),
    onRegisteredSW: (_url, registration) => {
      if (registration) setInterval(() => navigator.onLine && registration.update().catch(() => {}), HOUR);
    },
    onRegisterError: (error) => console.info('Offline use isn’t available:', error),
  });
}
