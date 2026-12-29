import { createStore, prefs } from './store';

/**
 * Settings that can be changed without a new release, by editing config.json on the web server.
 * Anything missing or malformed falls back to the defaults, so a typo can't take the app down.
 */
export interface RemoteConfig {
  /** Shown across the top of every page. */
  maintenance: string | null;
  /** Ids of tools to switch off for now, as in the address bar: "office-to-pdf". */
  pausedTools: string[];
  flags: { feedback: boolean; notifications: boolean };
}
export const DEFAULTS: RemoteConfig = { maintenance: null, pausedTools: [], flags: { feedback: true, notifications: true } };

export function parseConfig(input: unknown): RemoteConfig {
  const raw = (typeof input === 'object' && input ? input : {}) as { [K in keyof RemoteConfig]?: unknown };
  const flags = (typeof raw.flags === 'object' && raw.flags ? raw.flags : {}) as Record<string, unknown>;
  const flag = (name: keyof RemoteConfig['flags']) => (typeof flags[name] === 'boolean' ? flags[name] : DEFAULTS.flags[name]);
  return {
    maintenance: typeof raw.maintenance === 'string' && raw.maintenance.trim() ? raw.maintenance.trim().slice(0, 300) : null,
    pausedTools: Array.isArray(raw.pausedTools) ? raw.pausedTools.filter((id) => typeof id === 'string') : [],
    flags: { feedback: flag('feedback'), notifications: flag('notifications') },
  };
}

export const config = createStore<RemoteConfig>(readSaved());

function readSaved() {
  try {
    return parseConfig(JSON.parse(prefs.get('config') ?? 'null'));
  } catch {
    return DEFAULTS;
  }
}

export async function refreshConfig() {
  try {
    const response = await fetch(import.meta.env.VITE_CONFIG_URL || './config.json', { cache: 'no-store' });
    if (!response.ok) return;
    const next = parseConfig(await response.json());
    prefs.set('config', JSON.stringify(next));
    config.set(next);
  } catch {
    // Offline, or not JSON. The last known settings stand.
  }
}
