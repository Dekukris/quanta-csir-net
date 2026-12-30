import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { fixturePath } from './helpers';

interface Done { did: string; files: { name: string; bytes: string }[]; more: unknown[] }

test.skip(({ isMobile }) => !isMobile, 'The app is for phones');

/** Stands in for Bridge.java, and answers _in/ as OpenActivity.java does. */
async function insideApp(page: Page, sent: { file: string; type: string }[] = []) {
  await page.route('**/_in/*', (route) => route.fulfill({ body: readFileSync(fixturePath(sent[Number(route.request().url().split('/').at(-1))]!.file)), contentType: 'application/octet-stream' }));
  await page.addInitScript((files) => {
    localStorage.setItem('crayonpdf.introSeen', 'yes');
    const made: Record<string, { name: string; bytes: string }> = {};
    const done: Done[] = [];
    interface Done { did: string; files: { name: string; bytes: string }[]; more: unknown[] }
    const note = (did: string, ids: string[], ...more: unknown[]) => { done.push({ did, files: ids.map((id) => made[id]!), more }); return true; };
    Object.assign(window, {
      done,
      CrayonApp: {
        begin: (name: string) => { const id = crypto.randomUUID(); made[id] = { name, bytes: '' }; return id; },
        append: (id: string, piece: string) => { made[id]!.bytes += atob(piece); return true; },
        save: (id: string, type: string) => note('save', [id], type),
        share: (ids: string, type: string) => note('share', JSON.parse(ids), type),
        open: (id: string, type: string) => note('open', [id], type),
        print: (id: string, paper: string, landscape: boolean) => note('print', [id], paper, landscape),
        incoming: () => (sessionStorage.getItem('taken') ? '[]' : JSON.stringify(files)),
        taken: () => sessionStorage.setItem('taken', 'yes'),
        theme: (dark: boolean) => note('theme', [], dark),
        landscape: (on: boolean) => note('landscape', [], on),
        browse: (url: string) => note('browse', [], url),
        note: (what: string) => note('note', [], what),
      },
    });
  }, sent.map(({ file, type }) => ({ name: file, type })));
  await page.goto('./');
}
const what = (page: Page, did: string) => page.evaluate((name) => (window as unknown as { done: Done[] }).done.filter((d) => d.did === name), did);
const back = (page: Page) => page.evaluate(() => (window as unknown as { crayonBack: () => boolean }).crayonBack());
const bytes = (text: string) => Buffer.from(text, 'latin1');
const report = { file: 'report.pdf', type: 'application/pdf' };

test('a PDF from another app opens in the reader, once', async ({ page }) => {
  await insideApp(page, [report]);
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
  expect(page.url()).toContain('#/view/');
  await page.reload();
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open files: 1/ })).toHaveCount(1);
});

test('the same file, sent again, is still one open file', async ({ page }) => {
  await insideApp(page, [report]);
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /^Open files: 1/ })).toHaveCount(1);
});

test('save, share and print go through the app, with the whole file', async ({ page }) => {
  await insideApp(page, [report]);
  const actions = page.getByRole('navigation', { name: 'Actions' });
  await actions.getByRole('button', { name: 'Save' }).click();
  await actions.getByRole('button', { name: 'Share' }).click();
  await expect.poll(async () => (await what(page, 'share')).length).toBe(1);
  const original = readFileSync(fixturePath('report.pdf'));
  for (const did of ['save', 'share']) {
    const [{ files, more }] = await what(page, did) as [Done];
    expect(files[0]!.name).toBe('report.pdf');
    expect(bytes(files[0]!.bytes).equals(original)).toBe(true);
    expect(more).toEqual(['application/pdf']);
  }
  await actions.getByRole('button', { name: 'Print' }).click();
  const print = page.getByRole('dialog', { name: 'Print' });
  await print.getByRole('button', { name: 'Print', exact: true }).click();
  await expect.poll(async () => (await what(page, 'print')).length).toBe(1);
  const [printed] = await what(page, 'print') as [Done];
  expect((await PDFDocument.load(bytes(printed.files[0]!.bytes))).getPageCount()).toBe((await PDFDocument.load(original)).getPageCount());
  await expect(print).toHaveCount(0);
});

test('a file of several pieces arrives whole', async ({ page }) => {
  const photo = readFileSync(fixturePath('photo.jpg'));
  await insideApp(page);
  // Real PDFs may have anything after their end, which makes this one 2.5 MB.
  const large = Buffer.concat([readFileSync(fixturePath('report.pdf')), Buffer.alloc(2_500_000, photo)]);
  await page.goto('./#/view');
  await page.getByTestId('file-input').first().setInputFiles({ name: 'large.pdf', mimeType: 'application/pdf', buffer: large });
  await page.getByRole('navigation', { name: 'Actions' }).getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await what(page, 'save')).length).toBe(1);
  expect(bytes((await what(page, 'save'))[0]!.files[0]!.bytes).equals(large)).toBe(true);
});

test('back closes what’s on top, then leaves the rest to the app', async ({ page }) => {
  await insideApp(page, [report]);
  await page.getByRole('navigation', { name: 'Actions' }).getByRole('button', { name: 'Tools' }).click();
  const tools = page.getByRole('dialog', { name: 'Do more with this PDF' });
  await expect(tools).toBeVisible();
  expect(await back(page)).toBe(true);
  await expect(tools).toHaveCount(0);
  await page.getByRole('button', { name: /^Search/ }).first().click();
  await expect(page.getByRole('searchbox')).toBeVisible();
  expect(await back(page)).toBe(true);
  await expect(page.getByRole('searchbox')).toHaveCount(0);
  expect(await back(page)).toBe(false);
  await expect(page.getByRole('dialog', { name: 'report.pdf' })).toBeVisible();
});

test('the app isn’t offered, nothing is saved for offline use twice, and the bars follow the theme', async ({ page }) => {
  await insideApp(page);
  await expect(page.getByText(/^CrayonPDF \d/)).toBeVisible();
  await expect(page.getByText(/Android app/)).toHaveCount(0);
  await page.waitForTimeout(600); // the service worker would start after 0.3 s
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  await page.getByRole('button', { name: /Use dark theme/ }).click();
  expect((await what(page, 'theme')).at(-1)!.more).toEqual([true]);
});

test('Word to PDF opens in the browser', async ({ page }) => {
  await insideApp(page, [{ file: 'letter.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }]);
  await expect(page.getByText('letter.docx')).toBeVisible();
  await page.getByRole('link', { name: /PowerPoint to PDF/ }).first().click();
  await page.getByRole('button', { name: 'Open in browser' }).click();
  expect((await what(page, 'browse'))[0]!.more).toEqual(['https://crayonpdf.zeromoonlabs.in/#/office-to-pdf']);
});

test('a chosen file is copied, and one that can’t be read or saved is explained', async ({ page }) => {
  await insideApp(page);
  await page.goto('./#/jpg-to-pdf');
  await expect(page.getByText('anywhere on this page')).toHaveCount(0);
  const input = page.locator('[data-testid=file-input]:not([hidden] *)').first();
  await page.evaluate(() => {
    const real = File.prototype.stream;
    File.prototype.stream = () => { File.prototype.stream = real; throw new DOMException('gone', 'NotReadableError'); };
  });
  await input.setInputFiles(fixturePath('photo.jpg'));
  await expect.poll(async () => (await what(page, 'note')).map((d) => d.more[0])).toEqual(['unread']);
  await input.setInputFiles(fixturePath('photo.jpg'));
  await page.getByRole('button', { name: 'Make PDF' }).click();
  await page.evaluate(() => Object.assign((window as unknown as { CrayonApp: object }).CrayonApp, { begin: () => '' }));
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  await expect.poll(async () => (await what(page, 'note')).map((d) => d.more[0])).toEqual(['unread', 'failed']);
  expect(await what(page, 'save')).toEqual([]);
});
