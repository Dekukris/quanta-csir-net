/** Where the conversion server is: next to the app, unless the build says otherwise. */
export const serverUrl = (path: string) => new URL(path, new URL(import.meta.env?.VITE_SERVER_URL || 'api/', document.baseURI));

export interface ServerInfo {
  maxUploadBytes: number;
}

/** null when nothing that looks like our server answers. A web host's "not found" page doesn't count. */
export async function findServer(signal?: AbortSignal): Promise<ServerInfo | null> {
  const timeout = new AbortController();
  const stop = () => timeout.abort();
  const timer = setTimeout(stop, 10_000);
  signal?.addEventListener('abort', stop);
  try {
    const response = await fetch(serverUrl('health'), { signal: timeout.signal, cache: 'no-store' });
    const info = (await response.json()) as ServerInfo & { app?: string };
    return response.ok && info.app === 'crayonpdf' ? info : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
