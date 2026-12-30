import { loadImage } from '@napi-rs/canvas';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { download, expect, fixturePath, heavyPdf, openTool, test, textsOf } from './helpers';

const downloadButton = { name: 'Download', exact: true } as const;

test.describe('Merge PDF', () => {
  test('reorders with buttons, drops a page and merges in the order shown', async ({ page }) => {
    await openTool(page, 'merge', ['report.pdf', 'letter.pdf']);
    await expect(page.getByText('5 pages ·')).toBeVisible();
    await expect(page.getByTestId('page-thumb').first()).toBeVisible();
    await page.getByRole('button', { name: 'Move letter.pdf up' }).click();
    await page.getByRole('group', { name: 'Pages of report.pdf' }).getByRole('button', { name: 'Page 2, included' }).click();
    await page.getByRole('button', { name: 'Merge PDFs' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.name).toBe('letter-merged.pdf');
    expect(await textsOf(file.bytes)).toEqual(['LETTER-PAGE-1', 'LETTER-PAGE-2', 'REPORT-PAGE-1', 'REPORT-PAGE-3', 'REPORT-PAGE-4', 'REPORT-PAGE-5']);
  });

  test('reorders by dragging the handle', async ({ page }) => {
    await openTool(page, 'merge', ['form.pdf', 'letter.pdf']);
    const rows = page.getByTestId('file-row');
    await expect(rows.first()).toContainText('form.pdf');
    await expect(page.getByTestId('page-thumb')).toHaveCount(3);
    await rows.nth(1).getByTestId('drag-handle').hover(); // waits until the list stops moving
    const handle = (await rows.nth(1).getByTestId('drag-handle').boundingBox())!;
    const top = (await rows.nth(0).boundingBox())!;
    const x = handle.x + handle.width / 2;
    await page.mouse.move(x, handle.y + 20);
    await page.mouse.down();
    // Move like a hand does. The list ignores a pointer that teleports.
    for (let y = handle.y + 20; y > top.y + 10; y -= 14) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(16);
    }
    await expect(rows.first()).toContainText('letter.pdf');
    await page.mouse.up();
    await expect(rows.first()).toContainText('letter.pdf');
  });

  test('says which file is locked and works once it is removed', async ({ page }) => {
    await openTool(page, 'merge', ['report.pdf', 'locked.pdf', 'letter.pdf']);
    await expect(page.getByText('“locked.pdf” is password-protected.')).toBeVisible();
    const go = page.getByRole('button', { name: 'Merge PDFs' });
    await expect(go).toBeDisabled();
    await page.getByRole('button', { name: 'Remove locked.pdf' }).click();
    await go.click();
    await expect(page.getByText('Your file is ready')).toBeVisible();
  });
});

test.describe('Split PDF', () => {
  test('splits by range and zips several files', async ({ page }) => {
    await openTool(page, 'split', ['report.pdf']);
    await page.getByLabel('Pages', { exact: true }).fill('1-2, 5');
    await page.getByRole('button', { name: 'Make 2 files' }).click();
    const file = await download(page, page.getByRole('button', { name: 'Download all as ZIP' }));
    expect(file.name).toBe('report-split.zip');
    const zip = await JSZip.loadAsync(file.bytes);
    expect(Object.keys(zip.files)).toEqual(['report-pages-1-2.pdf', 'report-pages-5.pdf']);
    expect(await textsOf(await zip.file('report-pages-5.pdf')!.async('uint8array'))).toEqual(['REPORT-PAGE-5']);
  });

  test('explains a bad range as you type, and clears old results when options change', async ({ page }) => {
    await openTool(page, 'split', ['report.pdf']);
    const pages = page.getByLabel('Pages', { exact: true });
    await pages.fill('2-9');
    await expect(page.getByText('There’s no page 9. Choose pages between 1 and 5.')).toBeVisible();
    await pages.fill('2');
    await page.getByRole('button', { name: 'Make 1 file' }).click();
    await expect(page.getByText('Your file is ready')).toBeVisible();
    await page.getByText('Every few pages').click();
    await expect(page.getByText('Your file is ready')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Make 3 files' })).toBeVisible();
  });

  test('pages are chosen by tapping them, and can be looked at up close', async ({ page }) => {
    await openTool(page, 'split', ['report.pdf']);
    const tile = (n: number) => page.getByRole('list', { name: 'Page previews' }).getByRole('button', { name: `Page ${n}` });
    await tile(3).click(); // takes the place of page 1
    await tile(4).click();
    await expect(page.getByLabel('Pages', { exact: true })).toHaveValue('3-4');
    await tile(4).click();
    await expect(tile(4)).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Look closer' }).click();
    const close = page.getByRole('dialog', { name: 'Page 4 of 5' });
    await expect(close.getByAltText('Page 4')).toBeVisible();
    await close.getByRole('button', { name: 'Page after' }).click();
    const last = page.getByRole('dialog', { name: 'Page 5 of 5' });
    await last.getByRole('button', { name: 'Choose this page' }).click();
    await last.getByRole('button', { name: 'Close' }).click();
    await page.getByText('Put them all in one file').click();
    await page.getByRole('button', { name: 'Make 1 file' }).click();
    expect(await textsOf((await download(page, page.getByRole('button', downloadButton))).bytes)).toEqual(['REPORT-PAGE-3', 'REPORT-PAGE-5']);
  });

  test('cuts a file into parts, by typing or by tapping the first and last page', async ({ page }) => {
    await openTool(page, 'split', ['report.pdf']);
    await page.getByText('Cut into parts').click();
    await expect(page.getByLabel('Part 1, last page')).toHaveValue('2');
    await page.getByRole('radio', { name: '3' }).check({ force: true });
    const tile = (n: number) => page.getByRole('list', { name: 'Page previews' }).getByRole('button', { name: `Page ${n}` });
    await tile(1).click();
    await tile(2).click();
    await expect(page.getByText('Part 2: tap its first page.')).toBeVisible();
    await tile(4).click();
    await tile(3).click(); // either order
    await expect(page.getByLabel('Part 2, first page')).toHaveValue('3');
    await expect(page.getByLabel('Part 2, last page')).toHaveValue('4');
    await page.getByLabel('Part 3, first page').fill('');
    await expect(page.getByText('Part 3 needs a first and a last page.')).toBeVisible();
    await page.getByLabel('Part 3, first page').fill('5');
    await page.getByRole('button', { name: 'Make 3 files' }).click();
    const file = await download(page, page.getByRole('button', { name: 'Download all as ZIP' }));
    expect(Object.keys((await JSZip.loadAsync(file.bytes)).files)).toEqual(['report-pages-1-2.pdf', 'report-pages-3-4.pdf', 'report-pages-5.pdf']);
    await page.getByRole('button', { name: 'Remove part 3' }).click();
    await expect(page.getByText('1 page won’t be in any part.')).toBeVisible();
    await page.getByRole('button', { name: 'Add a part' }).click();
    await expect(page.getByLabel('Part 3, first page')).toHaveValue('5');
  });

  test('downloads one page on its own', async ({ page }) => {
    await openTool(page, 'split', ['report.pdf']);
    await page.getByText('Each page on its own').click();
    await page.getByRole('button', { name: 'Make 5 files' }).click();
    const file = await download(page, page.getByRole('button', { name: 'Download report-page-3.pdf' }));
    expect(await textsOf(file.bytes)).toEqual(['REPORT-PAGE-3']);
  });
});

test.describe('JPG to PDF', () => {
  test('puts JPG, PNG and WebP on A4 pages', async ({ page }) => {
    await openTool(page, 'jpg-to-pdf', ['photo.jpg', 'logo.png', 'photo.webp']);
    await page.getByText('A4', { exact: true }).click();
    await page.getByRole('button', { name: 'Make PDF' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    const sizes = (await PDFDocument.load(file.bytes)).getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
    expect(sizes).toEqual([[842, 595], [595, 842], [842, 595]]);
  });

  test('lower DPI and quality make a smaller file', async ({ page }) => {
    await openTool(page, 'jpg-to-pdf', ['photo.jpg']);
    await page.getByRole('button', { name: 'Make PDF' }).click();
    const big = await download(page, page.getByRole('button', downloadButton));
    await page.getByText('Low', { exact: true }).click();
    await page.getByText('72', { exact: true }).click();
    await page.getByRole('slider', { name: /Image quality/ }).fill('30');
    await page.getByRole('button', { name: 'Make PDF' }).click();
    const small = await download(page, page.getByRole('button', downloadButton));
    expect(small.bytes.length).toBeLessThan(big.bytes.length / 2);
  });
});

test.describe('PDF to JPG', () => {
  test('exports chosen pages at the chosen DPI', async ({ page }) => {
    await openTool(page, 'pdf-to-jpg', ['report.pdf']);
    await page.getByText('300', { exact: true }).click();
    await page.getByLabel('Pages', { exact: true }).fill('2');
    await page.getByRole('button', { name: 'Make 1 JPG' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.name).toBe('report-page-2.jpg');
    const image = await loadImage(Buffer.from(file.bytes));
    expect([image.width, image.height]).toEqual([1667, 2083]);
  });

  test('zips every page', async ({ page }) => {
    await openTool(page, 'pdf-to-jpg', ['report.pdf']);
    await page.getByRole('button', { name: 'Make 5 JPGs' }).click();
    const file = await download(page, page.getByRole('button', { name: 'Download all as ZIP' }));
    expect(Object.keys((await JSZip.loadAsync(file.bytes)).files)).toHaveLength(5);
  });

  test('shows progress and cancels at once, while the page stays responsive', async ({ page }) => {
    await page.goto('/#/pdf-to-jpg');
    await page.getByTestId('file-input').setInputFiles(await heavyPdf(60));
    await page.getByText('300', { exact: true }).click();
    await page.getByRole('button', { name: 'Make 60 JPGs' }).click();
    await expect.poll(async () => Number(await page.getByRole('progressbar').getAttribute('aria-valuenow'))).toBeGreaterThan(2);
    const longestFrame = await page.evaluate(async () => {
      let longest = 0;
      let last = performance.now();
      for (let i = 0; i < 40; i++) {
        await new Promise(requestAnimationFrame);
        longest = Math.max(longest, performance.now() - last);
        last = performance.now();
      }
      return longest;
    });
    expect(longestFrame).toBeLessThan(500);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('progressbar')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Make 60 JPGs' })).toBeEnabled();
  });
});

test.describe('Problems with files', () => {
  test('wrong type, damaged and locked files each say what to do', async ({ page }) => {
    await openTool(page, 'split', ['photo.jpg']);
    await expect(page.getByRole('alert')).toContainText('Choose a PDF file instead.');
    await openTool(page, 'pdf-to-jpg', ['corrupt.pdf']);
    await expect(page.getByRole('alert')).toContainText('“corrupt.pdf” is damaged');
    await page.getByRole('button', { name: 'Remove corrupt.pdf' }).click();
    await page.locator('[data-screen]').getByTestId('file-input').setInputFiles(fixturePath('locked.pdf'));
    // A locked file asks for its password right there.
    const screen = page.locator('[data-screen]');
    await expect(screen.getByRole('alert')).toContainText('“locked.pdf” is password-protected.');
    await screen.getByLabel('Password').fill('wrong');
    await screen.getByRole('button', { name: 'Unlock and use' }).click();
    await expect(screen.getByText('That password doesn’t open this file.')).toBeVisible();
    await screen.getByLabel('Password').fill('crayon');
    await screen.getByRole('button', { name: 'Unlock and use' }).click();
    await screen.getByRole('button', { name: 'Make 2 JPGs' }).click();
    await expect(screen.getByText('2 files ready')).toBeVisible();
  });

  test('a file over the limit is refused before any work starts', async ({ page }) => {
    await page.goto('/#/split');
    await page.getByTestId('file-input').evaluate((input: HTMLInputElement) => {
      const file = new File(['%PDF-'], 'huge.pdf', { type: 'application/pdf' });
      Object.defineProperty(file, 'size', { value: 3e9 });
      Object.defineProperty(input, 'files', { value: [file] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(page.getByRole('alert')).toContainText('“huge.pdf” is larger than');
  });
});
