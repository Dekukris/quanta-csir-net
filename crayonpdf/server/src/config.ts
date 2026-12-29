import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MB = 1024 * 1024;

export interface Config {
  port: number;
  /** Uploads and results live here, and it's wiped on every start. Give it a folder of its own. */
  dataDir: string;
  /** The built web app to serve, or null to run the API alone. */
  webDir: string | null;
  /** Served as /config.json in place of the built one, and read afresh each time. */
  configFile: string | null;
  /** Where feedback is kept, or null to turn it away. Unlike dataDir, it's never wiped. */
  feedbackDir: string | null;
  /** Websites on other addresses that may use this server. */
  allowedOrigins: string[];
  trustProxy: boolean;
  /** Everything about a job is deleted this long after its upload began. */
  keepMs: number;
  maxUploadBytes: number;
  maxStorageBytes: number;
  maxJobs: number;
  concurrency: number;
  timeoutMs: number;
  /** New jobs allowed per address per minute. */
  rateLimit: number;
}

export const defaults: Config = {
  port: 8080,
  dataDir: join(tmpdir(), 'crayonpdf-server'),
  webDir: null,
  configFile: null,
  feedbackDir: null,
  allowedOrigins: [],
  trustProxy: false,
  // A little under an hour, so that "deleted after 1 hour" is true even just before a clean-up.
  keepMs: 59 * 60_000,
  maxUploadBytes: 100 * MB,
  maxStorageBytes: 1024 * MB,
  maxJobs: 100,
  concurrency: 2,
  timeoutMs: 180_000,
  rateLimit: 60,
};

export function readConfig(env: NodeJS.ProcessEnv): Config {
  const number = (name: string, fallback: number, unit = 1) => {
    if (!env[name]) return fallback;
    const value = Number(env[name]);
    if (!(value > 0)) throw new Error(`${name} must be a number above zero, not "${env[name]}"`);
    return value * unit;
  };
  return {
    port: number('PORT', defaults.port),
    dataDir: env.DATA_DIR || defaults.dataDir,
    webDir: env.WEB_DIR || null,
    configFile: env.CONFIG_FILE || null,
    feedbackDir: env.FEEDBACK_DIR || null,
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    trustProxy: env.TRUST_PROXY === 'true',
    // Not configurable: the app promises one hour.
    keepMs: defaults.keepMs,
    maxUploadBytes: number('MAX_UPLOAD_MB', defaults.maxUploadBytes, MB),
    maxStorageBytes: number('MAX_STORAGE_MB', defaults.maxStorageBytes, MB),
    maxJobs: number('MAX_JOBS', defaults.maxJobs),
    concurrency: number('CONCURRENCY', defaults.concurrency),
    timeoutMs: number('TIMEOUT_SECONDS', defaults.timeoutMs, 1000),
    rateLimit: number('RATE_LIMIT', defaults.rateLimit),
  };
}
