import type { BrowserContext, Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { bytesOf } from '../unit/helpers';
import { download, expect, openTool, test } from './helpers';

async function album() {
  const doc = await PDFDocument.create();
  const [font, photo] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedJpg(bytesOf('photo.jpg'))];
  for (let i = 1; i <= 4; i++) {
    const page = doc.addPage([400, 560]);
    page.drawText(`Album page ${i}`, { x: 40, y: 500, size: 20, font });
    page.drawImage(photo, { x: 60, y: 250, width: 150, height: 100 });
  }
  return { name: 'album.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}
async function fingers(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page);
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
}

test.describe('Reading', () => {
  test.beforeEach(async ({ page }) => {
    await openTool(page, 'view');
    await page.getByTestId('file-input').setInputFiles(await album());
    await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
  });

  test('scrolling leaves only the PDF on screen, and a tap brings the buttons back', async ({ page }) => {
    const [top, bottom] = [page.getByTestId('view-top'), page.getByTestId('view-bottom')];
    await expect(top).toBeInViewport();
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.wheel(0, 200);
    await expect(top).not.toBeInViewport();
    await expect(bottom).not.toBeInViewport();
    await expect(page.getByText('Tap the page to bring the buttons back.')).toBeVisible();
    await page.mouse.click(width / 2, height / 2);
    await expect(top).toBeInViewport();
    await expect(bottom).toBeInViewport();
    // Going to a page by its number isn't scrolling, so the buttons stay.
    await page.getByLabel('Page, of 4').fill('3');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('region', { name: 'Page 3' })).toBeInViewport();
    await page.waitForTimeout(350);
    await expect(top).toBeInViewport();
    await page.mouse.wheel(0, 100);
    await expect(top).not.toBeInViewport();
    await page.keyboard.press('Tab');
    await expect(top.or(bottom).first()).toBeInViewport();
  });

  test('zoom stays under the fingers, and what’s zoomed in on is sharp', async ({ page, context, hasTouch }) => {
    test.skip(!hasTouch, 'needs a touch screen');
    const word = page.getByTestId('view-words').first().locator('span > span').first();
    const start = (await word.boundingBox())!;
    const [x, y] = [start.x + 50, start.y + 10];
    /** Where on the word the fingers are. */
    const under = async () => {
      const b = (await word.boundingBox())!;
      return [(x - b.x) / b.width, (y - b.y) / b.height, b.width / start.width] as const;
    };
    const before = await under();
    const touch = await fingers(context, page);
    await touch('touchStart', [x - 40, y]);
    await touch('touchStart', [x - 40, y], [x + 40, y]);
    for (let i = 1; i <= 10; i++) await touch('touchMove', [x - 40 - 4 * i, y], [x + 40 + 4 * i, y]);
    await expect.poll(async () => (await under())[2]).toBeCloseTo(2, 1);
    const during = await under();
    expect(during[0]).toBeCloseTo(before[0], 1);
    expect(during[1]).toBeCloseTo(before[1], 1);
    await expect(page.getByRole('button', { name: /^Zoom 100%/ })).toBeVisible(); // nothing is laid out again yet
    await touch('touchEnd');
    await expect(page.getByRole('button', { name: /^Zoom 200%/ })).toBeVisible();
    const after = await under();
    expect(after[0]).toBeCloseTo(before[0], 1);
    expect(after[1]).toBeCloseTo(before[1], 1);
    const detail = page.getByRole('region', { name: 'Page 1' }).getByTestId('detail');
    await expect(detail).toBeVisible();
    await expect.poll(() => detail.evaluate((el: HTMLCanvasElement) => el.width / el.getBoundingClientRect().width / Math.min(3, devicePixelRatio))).toBeCloseTo(1, 1);
    // Two quick taps go back.
    await page.touchscreen.tap(200, 420);
    await page.touchscreen.tap(200, 420);
    await expect(page.getByRole('button', { name: /^Zoom 100%/ })).toBeAttached();
    await expect(detail).toBeHidden();
  });

  test('pages can be turned and darkened, and Edit opens on the page being read', async ({ page }) => {
    const sheet = page.getByRole('region', { name: 'Page 1', exact: true });
    const was = (await sheet.boundingBox())!;
    await page.getByRole('button', { name: 'How it looks' }).click();
    await page.getByLabel('Dark pages').check();
    await page.getByRole('button', { name: 'Turn pages' }).click();
    await expect(page.locator('.night')).toBeAttached();
    await expect.poll(async () => { const b = (await sheet.boundingBox())!; return b.width / b.height; }).toBeCloseTo(was.height / was.width, 1);
    // The words turn along with the page.
    const word = (await page.getByTestId('view-words').first().locator('span > span').first().boundingBox())!;
    expect(word.height).toBeGreaterThan(word.width * 2);
    await page.getByLabel('Page, of 4').fill('3');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Page 3 of 4/ })).toBeVisible();
  });
});

test('a picture that was already in the PDF can be moved and removed', async ({ page }) => {
  await openTool(page, 'edit');
  await page.getByTestId('file-input').setInputFiles(await album());
  const spot = page.getByRole('button', { name: 'Picture in the PDF' });
  await spot.click();
  const picture = page.getByTestId('item').locator('image');
  await expect(picture).toBeVisible();
  const was = (await picture.boundingBox())!;
  const [x, y] = [was.x + was.width * 0.4, was.y + was.height * 0.6];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 50, y + 60, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await picture.boundingBox())!.y - was.y)).toBe(60);
  await expect(spot).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(spot.or(picture)).toBeVisible();
  await page.getByRole('button', { name: 'Redo' }).click();
  await page.getByRole('button', { name: 'Next page' }).click();
  await spot.click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(spot).toHaveCount(0);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Save PDF' }).click();
  const file = await download(page, page.getByRole('button', { name: 'Download', exact: true }));
  const doc = await PDFDocument.load(file.bytes);
  expect(doc.getPageCount()).toBe(4);
  await page.getByRole('button', { name: 'Close' }).last().click();
});
