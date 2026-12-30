import { createContext, useContext } from 'react';
import { inApp, shareInApp } from './android';
import { openDoc } from './desk';
import { isKind } from './files';
import { tray } from './store';
import type { OutputFile } from './types';

/** False in a tool that's still there, but behind another screen. */
export const OnScreen = createContext(true);
export const useOnScreen = () => useContext(OnScreen);

export const asFile = ({ name, blob }: OutputFile) => (blob instanceof File && blob.name === name ? blob : new File([blob], name, { type: blob.type || typeOf(name) }));
const typeOf = (name: string) => ({ pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' })[name.split('.').at(-1)!.toLowerCase()] ?? '';

/** Open PDFs in the reader, the first one in front. */
export function read(files: File[]) {
  const front = files.toReversed().map(openDoc).at(-1);
  if (front) window.location.hash = `#/view/${front}`;
}

/** Carry files straight into another tool. One PDF goes by way of the desk, so it's still there after a refresh. */
export function sendTo(toolId: string, files: File[]) {
  if (toolId === 'view') return read(files);
  if (files.length === 1 && isKind(files[0]!, 'pdf')) {
    window.location.hash = `#/${toolId}/${openDoc(files[0]!)}`;
    return;
  }
  tray.set(files);
  // Already on that address: the files still have to be noticed.
  if (window.location.hash === `#/${toolId}`) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else window.location.hash = `#/${toolId}`;
}

export const canShare = (files: File[]) => inApp || !!navigator.canShare?.({ files });
/** Resolves to false if sharing failed, rather than being called off. */
export async function share(files: File[]) {
  if (inApp) return shareInApp(files).catch(() => false);
  try {
    await navigator.share({ files });
  } catch (error) {
    return (error as Error).name === 'AbortError';
  }
  return true;
}
