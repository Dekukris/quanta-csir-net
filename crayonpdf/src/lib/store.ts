import { useSyncExternalStore } from 'react';
import { colourBars } from './android';

export function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
type Store<T> = ReturnType<typeof createStore<T>>;
export const useStore = <T,>(store: Store<T>) => useSyncExternalStore(store.subscribe, store.get);

/** Files dropped on the home screen, waiting for the user to pick a tool. */
export const tray = createStore<File[]>([]);

// localStorage throws in some private windows. Settings are a nicety, never a reason to crash.
export const prefs = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`crayonpdf.${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      localStorage.setItem(`crayonpdf.${key}`, value);
    } catch {
      /* not saved; the app still works */
    }
  },
};

export type Theme = 'light' | 'dark';
/** index.html sets the attribute before first paint, so there is no flash of the wrong theme. */
export const theme = createStore<Theme>(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
export function setTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  prefs.set('theme', next);
  theme.set(next);
  colourBars(next === 'dark');
}
colourBars(theme.get() === 'dark');

const readRoute = () => window.location.hash.replace(/^#\/?/, '');
/** The hash, e.g. `edit/1a2b3c4d`: a tool, and the open PDF to use it on. */
export const useRoute = () =>
  useSyncExternalStore((notify) => {
    window.addEventListener('hashchange', notify);
    return () => window.removeEventListener('hashchange', notify);
  }, readRoute);
