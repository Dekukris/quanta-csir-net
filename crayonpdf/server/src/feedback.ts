import { randomUUID } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Refused } from './jobs.ts';

export interface Feedback {
  message: string;
  screenshot: string | null;
  version: string;
  browser: string;
}
export const feedbackSchema = {
  type: 'object',
  required: ['message', 'version', 'browser'],
  additionalProperties: false,
  properties: {
    message: { type: 'string', minLength: 1, maxLength: 4000 },
    screenshot: { type: ['string', 'null'], pattern: '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' },
    version: { type: 'string', maxLength: 40 },
    browser: { type: 'string', maxLength: 600 },
  },
};

const MOST = 2000;

/** One JSON file per message, with the screenshot next to it. */
export async function saveFeedback(dir: string, { message, screenshot, version, browser }: Feedback) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if ((await readdir(dir)).length >= MOST) throw new Refused(503, 'feedback-full');
  const received = new Date().toISOString();
  const name = `${received.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
  const picture = screenshot ? Buffer.from(screenshot.slice(screenshot.indexOf(',') + 1), 'base64') : null;
  if (picture && !picture.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) throw new Refused(400, 'bad-request');
  if (picture) await writeFile(join(dir, `${name}.jpg`), picture, { mode: 0o600 });
  await writeFile(join(dir, `${name}.json`), JSON.stringify({ received, version, browser, message, screenshot: picture ? `${name}.jpg` : null }, null, 2), { mode: 0o600 });
}
