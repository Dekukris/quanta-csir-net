import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import type { Page } from '@playwright/test';
import { bytesOf } from '../unit/helpers';
import { download, expect, fixturePath, openTool, test, textsOf } from './helpers';

const drawn = 'canvas[data-drawn]';
async function longPdf(pages: number) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage(i === 2 ? [842, 595] : [595, 842]);
    page.drawText(`Chapter ${i}`, { x: 60, y: 500, size: 24, font });
    page.drawSquare({ x: 60, y: 300, size: 100, color: rgb(1, 0, 0) });
    if (i % 100 === 0) page.drawText('Rare café words', { x: 60, y: 100, size: 12, font });
  }
  return { name: 'long.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

test.describe('View PDF', () => {
  test('a long file scrolls, jumps, zooms and stays light', async ({ page }) => {
    await openTool(page, 'view');
    await page.getByTestId('file-input').setInputFiles(await longPdf(300));
    await expect(page.locator(drawn).first()).toBeVisible();
    const box = page.getByLabel('Page, of 300');
    await expect(box).toHaveValue('1');
    await page.keyboard.press('PageDown');
    await expect(async () => expect(await page.getByTestId('view-scroller').evaluate((el) => el.scrollTop)).toBeGreaterThan(200)).toPass();
    await box.fill('250');
    await box.press('Enter');
    await expect(box).toHaveValue('250');
    await expect(page.getByRole('region', { name: 'Page 250' }).locator(drawn)).toBeVisible();
    expect(await page.getByTestId('view-page').count()).toBeLessThan(10);
    const width = async () => (await page.getByRole('region', { name: 'Page 250' }).boundingBox())!.width;
    const before = await width();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(width).toBeCloseTo(before * 1.5, -1);
    await expect(box).toHaveValue('250');
    await page.getByRole('button', { name: /Fit to width/ }).click();
    await expect.poll(width).toBeCloseTo(before, 0);
  });

  test('search finds words through the whole file and steps between them', async ({ page }) => {
    await openTool(page, 'view');
    await page.getByTestId('file-input').setInputFiles(await longPdf(300));
    await expect(page.locator(drawn).first()).toBeVisible();
    await page.keyboard.press('Control+f');
    const field = page.getByLabel('Search this PDF');
    await field.fill('RARE cafe');
    await expect(page.getByText('1 of 3')).toBeVisible();
    await expect(page.locator('mark[data-current]')).toBeInViewport();
    await expect(page.getByRole('region', { name: 'Page 100' })).toBeVisible();
    await field.press('Enter');
    await expect(page.getByRole('region', { name: 'Page 200' }).locator('mark[data-current]')).toBeInViewport();
    await page.getByRole('button', { name: 'Previous result' }).click();
    await page.getByRole('button', { name: 'Previous result' }).click();
    await expect(page.getByText('3 of 3')).toBeVisible();
    await field.fill('missing');
    await expect(page.getByText('Not found')).toBeVisible();
    await field.press('Escape');
    await expect(page.getByRole('heading', { name: 'long.pdf' })).toBeVisible();
    await expect(page.locator('mark')).toHaveCount(0);
  });

  test('says when a file has no text to search', async ({ page }) => {
    const doc = await PDFDocument.create();
    doc.addPage().drawSquare({ size: 90 });
    await openTool(page, 'view');
    await page.getByTestId('file-input').setInputFiles({ name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) });
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByLabel('Search this PDF').fill('word');
    await expect(page.getByText('No text to search')).toBeVisible();
  });

  test('save, share and edit', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async (data) => { document.title = `shared ${data?.files?.[0]?.name} ${data?.files?.[0]?.type}`; };
    });
    await openTool(page, 'view', ['report.pdf']);
    const file = await download(page, page.getByRole('button', { name: 'Save' }));
    expect(file.name).toBe('report.pdf');
    expect(await textsOf(file.bytes)).toHaveLength(5);
    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page).toHaveTitle('shared report.pdf application/pdf');
    await page.evaluate(() => { navigator.canShare = () => false; });
    await page.getByRole('button', { name: 'Share' }).click();
    await expect(page.getByText('This browser can’t share files.')).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('dialog', { name: 'Editing report.pdf' })).toBeVisible();
    await expect(page.getByTestId('page-picture')).toBeVisible();
  });

  test('prints the chosen pages the chosen way', async ({ page }) => {
    await openTool(page, 'view');
    await page.getByTestId('file-input').setInputFiles(await longPdf(7)); // Page 2 lies on its side.
    await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printing = 'yes'; }; });
    const dialog = page.getByRole('dialog', { name: 'Print' });
    const open = () => page.getByRole('button', { name: 'Print' }).click();
    const pick = (label: string) => dialog.getByText(label, { exact: true }).click();
    /** Prints, and gives each sheet's size with the pages on it. */
    const print = async () => {
      await dialog.getByRole('button', { name: 'Print', exact: true }).click();
      await expect(page.locator('html[data-printing]')).toBeAttached();
      const sheets = await page.locator('.print-sheets > div').evaluateAll((all) => all.map((s) => [...s.querySelectorAll('img')].map((i) => i.alt.replace('Page ', '')).join()));
      const colour = await page.locator('.print-sheets img').first().evaluate((image: HTMLImageElement) => {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const pen = canvas.getContext('2d')!;
        pen.drawImage(image, 0, 0);
        const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
        return data.some((_, i) => i % 4 === 0 && Math.abs(data[i]! - data[i + 2]!) > 60);
      });
      // Making the PDF also sends the event that tells the app printing is over.
      const paper = await PDFDocument.load(await page.pdf({ preferCSSPageSize: true }));
      await page.evaluate(() => { delete document.documentElement.dataset.printing; });
      await expect(dialog).toHaveCount(0);
      await expect(page.locator('.print-sheets')).toHaveCount(0);
      return { sheets, sizes: paper.getPages().map((p) => `${Math.round(p.getWidth())}x${Math.round(p.getHeight())}`), colour };
    };

    await open();
    await expect(dialog.getByText('7 pages on 7 sheets')).toBeVisible();
    await pick('Even');
    await pick('Black & white');
    await dialog.getByText('More options').click();
    await dialog.getByLabel('Paper').selectOption('A4');
    // Page 2 comes first, so the paper lies on its side.
    expect(await print()).toEqual({ sheets: ['2', '4', '6'], sizes: ['842x595', '842x595', '842x595'], colour: false });

    await open();
    await pick('Pick');
    await expect(dialog.getByText('No pages chosen yet.')).toBeVisible();
    await dialog.getByLabel('Which pages').fill('1-9');
    await expect(dialog.getByText('There’s no page 9.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Select all' }).click();
    await dialog.getByRole('checkbox', { name: 'Page 4' }).click();
    await expect(dialog.getByLabel('Which pages')).toHaveValue('1-3, 5-7');
    await pick('Portrait');
    await dialog.getByText('More options').click();
    await dialog.getByRole('group', { name: 'Pages on each sheet' }).getByText('4').click();
    await pick('With margin');
    await dialog.getByLabel('Paper').selectOption('legal');
    await dialog.getByLabel('Last page first').check();
    expect(await print()).toEqual({ sheets: ['6,7', '1,2,3,5'], sizes: ['612x1008', '612x1008'], colour: true });

    await open();
    await pick('PDF file');
    await pick('Pick');
    await dialog.getByLabel('Which pages').fill('1-3');
    const own = await download(page, dialog.getByRole('button', { name: 'Save PDF' }));
    expect(own.name).toBe('long-print.pdf');
    expect((await PDFDocument.load(own.bytes)).getPages().map((p) => p.getWidth())).toEqual([595, 842, 595]);
    await expect(dialog).toHaveCount(0);
  });

  test('a locked file opens with its password', async ({ page }) => {
    await openTool(page, 'view', ['locked.pdf']);
    const field = page.getByLabel('Password', { exact: true });
    await field.fill('wrong');
    await field.press('Enter');
    await expect(page.getByText('That password doesn’t open this file.')).toBeVisible();
    await field.fill('crayon');
    await field.press('Enter');
    await expect(page.locator(drawn).first()).toBeVisible();
    await expect(page.getByTestId('view-words').first()).toContainText('LETTER-PAGE-1');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Your PDF buddy' })).toBeVisible();
    await page.getByRole('link', { name: 'locked.pdf' }).click(); // still open, and not asked twice
    await expect(page.locator(drawn).first()).toBeVisible();
  });

  test('a damaged file is explained', async ({ page }) => {
    await openTool(page, 'view', ['corrupt.pdf']);
    await expect(page.getByRole('alert')).toContainText('is damaged');
  });
});

test.describe('Files from other apps', () => {
  /** What Android does when the app is picked in the Share menu: send a form that the service worker answers. */
  async function shareTo(page: Page, files: string[]) {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50));
      document.body.insertAdjacentHTML('beforeend', '<form id="share" action="./share" method="post" enctype="multipart/form-data"><input type="file" name="files" multiple></form>');
    });
    await page.locator('#share input').setInputFiles(files.map(fixturePath));
    await page.evaluate(() => (document.querySelector('#share') as HTMLFormElement).submit());
  }

  // The shared `test` page blocks service workers, so these open their own.
  test('a shared PDF opens in the reader, even offline and on the first run', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, serviceWorkers: 'allow' });
    const page = await context.newPage();
    const uploads: string[] = [];
    context.on('request', (r) => r.method() !== 'GET' && r.serviceWorker() && uploads.push(r.url()));
    await shareTo(page, ['report.pdf']);
    await expect(page.getByRole('heading', { name: 'report.pdf' })).toBeVisible();
    await expect(page.locator(drawn).first()).toBeVisible();
    await expect(page).toHaveURL(/\/#\/view\/\w+$/);
    expect(await page.evaluate(() => caches.has('crayonpdf-shared'))).toBe(false);
    await context.setOffline(true);
    await shareTo(page, ['letter.pdf']);
    await expect(page.getByRole('heading', { name: 'letter.pdf' })).toBeVisible();
    await expect(page.locator(drawn).first()).toBeVisible();
    expect(uploads).toEqual([]);
    await context.close();
  });

  test('several shared PDFs all open, and mixed files wait for a tool', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, serviceWorkers: 'allow' });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem('crayonpdf.introSeen', 'yes'));
    await shareTo(page, ['report.pdf', 'letter.pdf']);
    await expect(page.getByRole('heading', { name: 'report.pdf' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open files: 2' })).toBeVisible();
    await shareTo(page, ['photo.jpg', 'letter.pdf']);
    await expect(page.getByText('2 files')).toBeVisible();
    await page.getByRole('link', { name: /Merge PDF/ }).click();
    await expect(page.getByTestId('file-row').first()).toBeVisible();
    await context.close();
  });

  test('“Open with” on a computer goes to the reader', async ({ page }) => {
    await page.addInitScript((bytes) => {
      const file = new File([new Uint8Array(bytes)], 'from-disk.pdf', { type: 'application/pdf' });
      Object.defineProperty(window, 'launchQueue', { value: { setConsumer: (take: (launch: object) => void) => setTimeout(() => take({ files: [{ getFile: async () => file }] })) } });
    }, [...bytesOf('letter.pdf')]);
    await page.goto('/?open');
    await expect(page.getByRole('heading', { name: 'from-disk.pdf' })).toBeVisible();
    await expect(page.locator(drawn).first()).toBeVisible();
  });
});
