import JSZip from 'jszip';
import { download, expect, openTool, test, textsOf } from './helpers';

// No server here: the shared `test` fails if anything at all is uploaded.
const downloadButton = { name: 'Download', exact: true } as const;
const ready = { timeout: 60_000 };

test.describe('Office converter on the device', () => {
  test.setTimeout(90_000);

  test('Word to PDF works, then works again offline', async ({ page, context }) => {
    // Set up before the converter runs: adding a route while its worker is alive can hang Playwright.
    let cutOff = false;
    let pieces = 0;
    await context.route('**/*.bin', (r) => {
      pieces++;
      return cutOff ? r.abort() : r.continue();
    });
    await openTool(page, 'office-to-pdf', ['letter.docx']);
    await expect(page.getByText('Works on your device, nothing is uploaded.')).toBeVisible();
    await expect(page.getByText('First time only:')).toBeVisible();
    await page.getByRole('button', { name: 'Make PDF' }).click();
    const button = page.getByRole('region', { name: 'Result' }).getByRole('button', downloadButton);
    await expect(button).toBeVisible(ready);
    const file = await download(page, button);
    expect(file.name).toBe('letter.pdf');
    expect((await textsOf(file.bytes)).join()).toMatch(/WORD-FIXTURE-TEXT.*SECOND-PAGE/s);

    // The big pieces come from this device the second time.
    expect(pieces).toBeGreaterThan(0);
    pieces = 0;
    cutOff = true;
    await page.getByText('Low', { exact: true }).click();
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(button).toBeVisible(ready);
    expect(pieces).toBe(0);
  });

  test('a mixed batch keeps the good files and explains the bad one', async ({ page }) => {
    await openTool(page, 'office-to-pdf', ['letter.doc', 'locked.docx', 'slides.pptx']);
    await page.getByRole('button', { name: 'Make 3 PDFs' }).click();
    await expect(page.getByRole('alert')).toContainText('“locked.docx” is password-protected', ready);
    const all = page.getByRole('button', { name: 'Download all as ZIP' });
    await expect(all).toBeVisible(ready);
    const zip = await JSZip.loadAsync((await download(page, all)).bytes);
    expect(Object.keys(zip.files).sort()).toEqual(['letter.pdf', 'slides.pdf']);
    expect((await textsOf(await zip.file('slides.pdf')!.async('uint8array'))).length).toBe(3);
  });

  test('a broken download is explained, and trying again works', async ({ page }) => {
    let broken = true;
    await page.context().route('**/*.bin', (r) => (broken ? r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }) : r.continue()));
    await openTool(page, 'office-to-pdf', ['linked-template.docx']);
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(page.getByRole('alert')).toContainText('The converter couldn’t be downloaded.', ready);
    broken = false;
    await page.getByRole('button', { name: /Try again|Make PDF/ }).first().click();
    await expect(page.getByRole('region', { name: 'Result' }).getByRole('button', downloadButton)).toBeVisible(ready);
  });

  test('cancelling stops it at once', async ({ page }) => {
    await openTool(page, 'office-to-pdf', ['letter.docx']);
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'Make PDF' })).toBeEnabled();
  });
});

test('PDF to Word and PowerPoint keeps the text editable', async ({ page }) => {
  await openTool(page, 'pdf-to-office', ['report.pdf']);
  await page.getByRole('button', { name: 'Make Word file' }).click();
  const word = await download(page, page.getByRole('button', downloadButton));
  expect(word.name).toBe('report.docx');
  expect(await (await JSZip.loadAsync(word.bytes)).file('word/document.xml')!.async('string')).toContain('>REPORT-PAGE-1<');
  await page.getByText('PowerPoint', { exact: true }).click();
  await page.getByRole('button', { name: 'Make PowerPoint file' }).click();
  const slides = await JSZip.loadAsync((await download(page, page.getByRole('button', downloadButton))).bytes);
  expect(await slides.file('ppt/slides/slide5.xml')!.async('string')).toContain('>REPORT-PAGE-5<');
});
