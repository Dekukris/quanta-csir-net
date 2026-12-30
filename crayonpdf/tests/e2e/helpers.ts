import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { pageTexts } from '../unit/helpers';

export const fixturePath = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

/** Every test runs with the intro already seen, and fails on console errors or on anything leaving the browser. */
export const test = base.extend<{ intro: boolean; server: 'never' | 'used' | 'unreliable' }>({
  intro: [false, { option: true }],
  /** Whether the test may talk to the conversion server. `unreliable` also allows failed requests. */
  server: ['never', { option: true }],
  page: async ({ page, intro, server, baseURL }, use) => {
    const problems: string[] = [];
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) {
        if (m.text().includes('Service Worker registration blocked')) return;
        if (!(server === 'unreliable' && m.text().startsWith('Failed to load resource'))) problems.push(m.text());
      }
    });
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('request', (r) => {
      const url = new URL(r.url());
      const local = url.protocol === 'blob:' || url.protocol === 'data:' || url.origin === baseURL;
      if (server !== 'never' && url.origin === baseURL && url.pathname.startsWith('/api/')) return;
      if (!local || url.pathname.startsWith('/api/') || r.method() !== 'GET') problems.push(`Unexpected request: ${r.method()} ${r.url()}`);
    });
    if (!intro) await page.addInitScript(() => localStorage.setItem('crayonpdf.introSeen', 'yes'));
    await use(page);
    expect(problems).toEqual([]);
  },
});
export { expect };

/** The first one on screen, not in a tool that's still there but behind this one. */
export const fileInput = (page: Page) => page.locator('[data-testid=file-input]:not([hidden] *)').first();

export async function openTool(page: Page, id: string, files: string[] = []) {
  await page.goto(`/#/${id}`);
  if (files.length) await fileInput(page).setInputFiles(files.map(fixturePath));
}

export async function download(page: Page, button: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), bytes: new Uint8Array(await readFile(await file.path())) };
}

/** Start a job and leave before it can finish. */
export const runAndLeave = (page: Page, button: string) => page.getByRole('button', { name: button }).evaluate((el: HTMLButtonElement) => {
  el.click();
  window.location.hash = '#/';
});

export const textsOf = (bytes: Uint8Array) => pageTexts(new Blob([bytes as Uint8Array<ArrayBuffer>]));

/** "1.5 MB" -> bytes */
export function parseSize(text: string): number {
  const [, value, unit] = /([\d.]+) (B|KB|MB)/.exec(text)!;
  return Number(value) * { B: 1, KB: 1024, MB: 1024 ** 2 }[unit as 'B' | 'KB' | 'MB'];
}

/** A long, slow-to-draw PDF, for testing cancel and progress. */
export async function heavyPdf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([595, 842]);
    for (let n = 0; n < 150; n++) page.drawCircle({ x: (n * 37) % 595, y: (n * 91) % 842, size: 60, opacity: 0.3 });
  }
  return { name: 'heavy.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}
