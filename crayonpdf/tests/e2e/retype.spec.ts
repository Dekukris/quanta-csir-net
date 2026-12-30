import type { Page } from '@playwright/test';
import { download, expect, fixturePath, openTool, test, textsOf } from './helpers';

const pick = (page: Page, name: string) => page.getByRole('group', { name: 'Editing tools' }).getByRole('button', { name, exact: true }).click();
const own = (page: Page, text: string) => page.getByRole('button', { name: `Change text: ${text}`, exact: true });
const angle = async (page: Page) => Number(/rotate\((.*?)\)/.exec((await page.getByTestId('item').last().getAttribute('transform'))!)![1]);
async function save(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Save PDF' }).click();
  return download(page, page.getByRole('region', { name: 'Result' }).getByRole('button', { name: 'Download', exact: true }));
}

test.describe('Changing the PDF’s own text', () => {
  test('a tapped line can be typed over, and the old words leave the file', async ({ page }) => {
    await openTool(page, 'edit', ['report.pdf']);
    await pick(page, 'Edit text');
    await own(page, 'REPORT-PAGE-1').click();
    await expect(page.getByLabel('Text on the page')).toBeFocused();
    await expect(page.getByLabel('Text on the page')).toHaveValue('REPORT-PAGE-1');
    await page.getByLabel('Text on the page').fill('REPORT-PAGE-1 PAGE');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByTestId('item')).toHaveAttribute('aria-label', 'Text: REPORT-PAGE-1 PAGE');
    await expect(own(page, 'REPORT-PAGE-1')).toHaveCount(0);
    // It's back after a refresh, and one step takes it away.
    await page.waitForTimeout(500);
    await page.reload();
    await openTool(page, 'edit', ['report.pdf']);
    await expect(page.getByTestId('item')).toHaveAttribute('aria-label', 'Text: REPORT-PAGE-1 PAGE');
    // The next page's line is emptied.
    await page.getByRole('button', { name: 'Next page' }).click();
    await pick(page, 'Edit text');
    await own(page, 'REPORT-PAGE-2').click();
    await page.getByLabel('Text on the page').fill('');
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Removed').first()).toBeVisible();
    await expect(page.getByTestId('run')).toHaveCount(0);
    const { bytes } = await save(page);
    expect(await textsOf(bytes)).toEqual(['REPORT-PAGE-1 PAGE', '', 'REPORT-PAGE-3', 'REPORT-PAGE-4', 'REPORT-PAGE-5']);
  });

  test('looking at a line without changing it leaves the file alone', async ({ page }) => {
    await openTool(page, 'edit', ['report.pdf']);
    await pick(page, 'Edit text');
    await own(page, 'REPORT-PAGE-1').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Text on the page')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('item')).toHaveCount(0);
    await expect(own(page, 'REPORT-PAGE-1')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute('aria-disabled', 'true');
  });
});

test.describe('A picture on the page', () => {
  test('buttons make it bigger, smaller and turned, and say how to do it by hand', async ({ page }) => {
    await openTool(page, 'edit', ['report.pdf']);
    const choosing = page.waitForEvent('filechooser');
    await pick(page, 'Picture');
    await (await choosing).setFiles(fixturePath('photo.jpg'));
    await expect(page.getByText('drag to move, pull a corner to size')).toBeVisible();
    const width = async () => (await page.getByTestId('item').locator('image').boundingBox())!.width;
    const was = await width();
    await page.getByRole('button', { name: 'Bigger' }).click();
    await expect.poll(width).toBeGreaterThan(was * 1.05);
    await page.getByRole('button', { name: 'Smaller' }).click();
    await expect.poll(width).toBeCloseTo(was, 0);
    await page.getByRole('button', { name: 'Turn a quarter' }).click();
    expect(await angle(page)).toBe(90);
    for (const id of ['handle', 'handle-00', 'handle-10', 'handle-01', 'turn-handle']) await expect(page.getByTestId(id)).toBeVisible();
  });

  test('fingers move, size and turn it without the page scrolling away', async ({ page, context, hasTouch }) => {
    test.skip(!hasTouch, 'needs a touch screen');
    await openTool(page, 'edit', ['report.pdf']);
    const choosing = page.waitForEvent('filechooser');
    await pick(page, 'Picture');
    await (await choosing).setFiles(fixturePath('photo.jpg'));
    const picture = page.getByTestId('item').locator('image');
    await expect(page.getByTestId('turn-handle')).toBeVisible();
    const cdp = await context.newCDPSession(page);
    const touch = (type: string, ...points: [number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchMove', touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const middle = async (id?: string) => {
      const b = (await (id ? page.getByTestId(id).locator('circle').first() : picture).boundingBox())!;
      return [b.x + b.width / 2, b.y + b.height / 2, b.width] as const;
    };
    const dragBy = async ([x, y]: readonly number[], dx: number, dy: number) => {
      await touch('touchStart', [x!, y!]);
      for (let i = 1; i <= 8; i++) await touch('touchMove', [x! + (dx * i) / 8, y! + (dy * i) / 8]);
      await touch('touchEnd');
    };
    const start = await middle();
    await dragBy(start, 20, 70);
    await expect.poll(async () => (await middle())[1]).toBeCloseTo(start[1] + 70, 0);
    await dragBy(await middle('handle-00'), 40, 27);
    await expect.poll(async () => (await middle())[2]).toBeLessThan(start[2] - 25);
    const small = await middle();
    await touch('touchStart', [small[0], small[1]]);
    await touch('touchStart', [small[0], small[1]], [small[0] + 40, small[1]]);
    for (let i = 1; i <= 8; i++) await touch('touchMove', [small[0] - i * 3, small[1]], [small[0] + 40 + i * 3, small[1]]);
    await touch('touchEnd');
    await expect.poll(async () => (await middle())[2]).toBeGreaterThan(small[2] * 1.5);
    await expect(page.getByText('100%', { exact: true })).toBeVisible(); // the page itself stayed as it was
    const [x, y] = await middle();
    const top = await middle('turn-handle');
    await dragBy(top, x + 100 - top[0], y - top[1]);
    await expect.poll(() => angle(page)).toBe(90);
  });
});

test('Protect PDF locks a file with a password, which isn’t kept anywhere', async ({ page }) => {
  await openTool(page, 'protect', ['report.pdf']);
  const lock = page.getByRole('button', { name: 'Lock PDF' });
  await expect(lock).toBeDisabled();
  await page.getByLabel('New password').fill('mango-tree-7');
  await page.getByLabel('Type it again').fill('mango-tree-8');
  await expect(page.getByText('This isn’t the same as the first one.')).toBeVisible();
  await expect(lock).toBeDisabled();
  await page.getByLabel('Type it again').fill('mango-tree-7');
  await lock.click();
  const file = await download(page, page.getByRole('region', { name: 'Result' }).getByRole('button', { name: 'Download', exact: true }));
  expect(file.name).toBe('report-protected.pdf');
  await expect(textsOf(file.bytes)).rejects.toMatchObject({ name: 'PasswordException' });
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => { const r = indexedDB.open('crayonpdf'); r.onsuccess = () => resolve(r.result); });
    const all = await Promise.all([...db.objectStoreNames].map((name) => new Promise((resolve) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); })));
    return JSON.stringify([all, { ...localStorage }, { ...sessionStorage }]);
  });
  expect(stored).toContain('report.pdf');
  expect(stored).not.toContain('mango-tree');
});
