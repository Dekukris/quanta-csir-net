import type { Locator, Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { download, expect, fixturePath, openTool, test, textsOf } from './helpers';

const downloadButton = { name: 'Download', exact: true } as const;
const stage = (page: Page) => page.getByTestId('stage');
const items = (page: Page) => page.getByTestId('item');
const pick = (page: Page, name: string) => page.getByRole('group', { name: 'Editing tools' }).getByRole('button', { name, exact: true }).click();
async function openEditor(page: Page, file = 'report.pdf') {
  await openTool(page, 'edit', [file]);
  await expect(page.getByTestId('page-picture')).toBeVisible();
}
async function organise(page: Page) {
  await page.getByRole('button', { name: /Organise pages/ }).click();
  await expect(page.getByTestId('page-tile').first()).toBeVisible();
}
/** Drag between two spots, given as shares of the element's size. */
async function drag(page: Page, on: Locator, from: [number, number], to: [number, number]) {
  await on.scrollIntoViewIfNeeded();
  const box = (await on.boundingBox())!;
  await page.mouse.move(box.x + from[0] * box.width, box.y + from[1] * box.height);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0] * box.width, box.y + to[1] * box.height, { steps: 6 });
  await page.mouse.up();
}
async function tap(on: Locator, x: number, y: number) {
  const box = (await on.boundingBox())!;
  await on.click({ position: { x: box.width * x, y: box.height * y } });
}
async function save(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Save PDF' }).click();
  return download(page, page.getByRole('region', { name: 'Result' }).getByRole('button', downloadButton));
}

test.describe('Edit PDF', () => {
  test('text and shapes go in the file, and the result steps aside once more is changed', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Save PDF' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await pick(page, 'Add text');
    await tap(stage(page), 0.2, 0.4);
    // Choosing a colour before typing anything must not lose the box.
    await page.getByTitle('Red', { exact: true }).click();
    await page.getByRole('textbox', { name: 'Text on the page' }).fill('Approved\nby Asha');
    await pick(page, 'Highlight');
    await drag(page, stage(page), [0.1, 0.12], [0.8, 0.18]);
    await expect(items(page)).toHaveCount(2);
    await expect(items(page).first().locator('text')).toHaveAttribute('fill', '#d02a1e');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('estimate')).toContainText('About');
    await page.keyboard.press('Escape');
    const file = await save(page);
    await page.keyboard.press('Escape');
    expect(file.name).toBe('report-edited.pdf');
    expect((await textsOf(file.bytes))[0]).toBe('REPORT-PAGE-1Approvedby Asha');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(items(page)).toHaveCount(1);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Result', exact: true })).toBeHidden();
    await page.getByText('Your last result').click(); // put away, not lost
    await expect(page.getByRole('region', { name: 'Earlier result' })).toContainText('report-edited.pdf');
  });

  test('things can be moved, resized, changed and removed, and every step undone', async ({ page }) => {
    await openEditor(page);
    await pick(page, 'Box');
    await drag(page, stage(page), [0.2, 0.4], [0.5, 0.5]);
    const box = items(page).first();
    const before = (await box.boundingBox())!;
    const place = await box.getAttribute('transform');
    await drag(page, box, [0.5, 0.5], [1, 1.5]);
    const moved = (await box.boundingBox())!;
    expect(moved.x - before.x).toBeGreaterThan(before.width * 0.4);
    const outline = box.locator('path').first();
    const d = await outline.getAttribute('d');
    await drag(page, page.getByTestId('handle'), [0.5, 0.5], [2, 1]);
    expect(await outline.getAttribute('d')).not.toBe(d);
    await page.getByRole('slider', { name: 'Thickness' }).fill('9');
    await expect(outline).toHaveAttribute('stroke-width', '9');
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(items(page)).toHaveCount(0);
    for (let i = 0; i < 4; i++) await page.keyboard.press('Control+z');
    await expect(box).toHaveAttribute('transform', place!);
    await page.keyboard.press('Control+z');
    await expect(items(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Control+Shift+z');
    await expect(items(page)).toHaveCount(1);
  });

  test('pages can be turned, moved and removed', async ({ page }) => {
    await openEditor(page);
    await organise(page);
    await page.getByRole('button', { name: 'Turn page' }).click();
    await page.getByRole('button', { name: 'Move page later' }).click();
    await page.getByRole('button', { name: 'Page 5', exact: true }).click();
    await page.getByRole('button', { name: 'Remove page' }).click();
    await expect(page.getByTestId('page-tile')).toHaveCount(4);
    const { bytes } = await save(page);
    expect((await textsOf(bytes)).map((t) => t.at(-1))).toEqual(['2', '1', '3', '4']);
    expect((await PDFDocument.load(bytes)).getPages().map((p) => p.getRotation().angle)).toEqual([0, 90, 0, 0]);
  });

  test('pages can be dragged into a new order', async ({ page }) => {
    await openEditor(page);
    await organise(page);
    const grip = page.getByTestId('page-grip').first();
    await grip.scrollIntoViewIfNeeded();
    await expect(page.getByTestId('page-thumb').first()).toBeVisible();
    const from = (await grip.boundingBox())!;
    const to = (await page.getByTestId('page-grip').nth(1).boundingBox())!;
    await page.mouse.move(from.x + 20, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(to.x + 40, to.y + 10, { steps: 20 });
    await page.mouse.up();
    expect((await textsOf((await save(page)).bytes)).map((t) => t.at(-1))).toEqual(['2', '1', '3', '4', '5']);
  });

  test('a refresh loses nothing', async ({ page }) => {
    await openEditor(page);
    await pick(page, 'Add text');
    await tap(stage(page), 0.2, 0.4);
    await page.keyboard.type('Half finished');
    await page.waitForTimeout(800); // saved shortly after each change
    await page.reload(); // even with the text box still open
    await expect(page.getByRole('region', { name: 'Unfinished edit' })).toContainText('report.pdf');
    await page.getByRole('button', { name: 'Carry on' }).click();
    await expect(items(page)).toHaveAccessibleName('Text: Half finished');
    expect((await textsOf((await save(page)).bytes))[0]).toContain('Half finished');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Open another PDF' }).click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByText('Carry on where you left off?')).toBeHidden();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Choose a PDF' })).toBeVisible();
    await expect(page.getByText('Carry on where you left off?')).toBeHidden();
  });

  test('everything but drawing works with the keyboard alone', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: 'Add text', exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Put it in the middle' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Typed');
    await page.keyboard.press('Escape');
    const item = items(page).first();
    await item.focus();
    expect(await item.locator('.ring').evaluate((el) => getComputedStyle(el).strokeWidth)).toBe('3px');
    const before = await item.getAttribute('transform');
    await page.keyboard.press('ArrowRight');
    expect(await item.getAttribute('transform')).not.toBe(before);
    await page.keyboard.press('Enter');
    await page.keyboard.type(' twice');
    await page.keyboard.press('Escape');
    await expect(item).toHaveAccessibleName('Text: Typed twice');
    await item.focus();
    await page.keyboard.press('Delete');
    await expect(items(page)).toHaveCount(0);
    await expect(stage(page)).toBeFocused();
  });

  test('a signature can be drawn, used again, or taken from a photo', async ({ page }) => {
    await openEditor(page);
    await pick(page, 'Sign');
    await drag(page, page.getByTestId('signature-pad'), [0.2, 0.6], [0.7, 0.3]);
    await page.getByRole('button', { name: 'Add to page' }).click();
    await expect(items(page)).toHaveAccessibleName('Drawing');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByTestId('page-picture')).toBeVisible();
    await pick(page, 'Sign');
    await page.getByRole('button', { name: 'Use the last one again' }).click();
    await expect(items(page)).toHaveCount(1);
    await pick(page, 'Sign');
    await page.getByRole('dialog', { name: 'Add your signature' }).getByTestId('file-input').setInputFiles(fixturePath('desk.jpg'));
    await expect(page.getByRole('img', { name: 'Your signature' })).toBeVisible();
    await page.getByRole('button', { name: 'Add to page' }).click();
    await expect(items(page).last()).toHaveAccessibleName('Picture');
    const doc = await PDFDocument.load((await save(page)).bytes);
    expect(doc.getPageCount()).toBe(5);
  });

  test('Hindi text is kept, as a picture', async ({ page }) => {
    await openEditor(page);
    await pick(page, 'Add text');
    await tap(stage(page), 0.2, 0.4);
    await page.getByRole('textbox', { name: 'Text on the page' }).fill('स्वीकृत');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Save PDF' }).click();
    await expect(page.getByText('It’s saved as a picture')).toBeVisible();
  });

  test('a locked file asks for its password, and the next file still opens', async ({ page }) => {
    await openTool(page, 'edit', ['locked.pdf']);
    await expect(page.getByRole('alert')).toContainText('Type its password');
    await page.getByTestId('file-input').setInputFiles(fixturePath('letter.pdf'));
    await expect(page.getByTestId('page-picture')).toBeVisible();
  });

  test('a locked file can be edited once its password is typed', async ({ page }) => {
    await openTool(page, 'edit', ['locked.pdf']);
    await page.getByLabel('Password').fill('crayon');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('page-picture')).toBeVisible();
  });
});

test.describe('Edit PDF by touch', () => {
  test.skip(({ hasTouch }) => !hasTouch);
  test('tapping adds text and drawing draws, without scrolling the page away', async ({ page }) => {
    await openEditor(page);
    await pick(page, 'Add text');
    await stage(page).scrollIntoViewIfNeeded();
    const box = (await stage(page).boundingBox())!;
    await page.touchscreen.tap(box.x + 80, box.y + 150);
    await expect(page.getByRole('textbox', { name: 'Text on the page' })).toBeFocused();
    await page.keyboard.type('Tapped');
    await pick(page, 'Draw');
    await expect(items(page)).toHaveCount(1);
    await stage(page).scrollIntoViewIfNeeded();
    const scrolled = await page.evaluate(() => scrollY);
    const at = (await stage(page).boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const send = (type: string, y?: number) => touch.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: y === undefined ? [] : [{ x: at.x + 100, y: at.y + y }] });
    await send('touchStart', 250);
    for (let y = 240; y > 100; y -= 20) await send('touchMove', y);
    await send('touchEnd');
    await expect(items(page)).toHaveCount(2);
    expect((await items(page).last().boundingBox())!.height).toBeGreaterThan(100);
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
  });
});

test.describe('Unlock PDF', () => {
  test('a wrong password is explained, and the right one opens the file for good', async ({ page }) => {
    await openTool(page, 'unlock', ['locked.pdf']);
    await expect(page.getByText('Your file and password stay on this device')).toBeVisible();
    await page.getByLabel('Password', { exact: true }).fill('Crayon');
    await expect(page.getByRole('button', { name: 'Unlock PDF' })).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('That password doesn’t open “locked.pdf”.');
    await page.getByLabel('Password', { exact: true }).fill('crayon');
    await page.getByRole('button', { name: 'Unlock PDF' }).click();
    const file = await download(page, page.getByRole('region', { name: 'Result' }).getByRole('button', downloadButton));
    expect(file.name).toBe('locked-unlocked.pdf');
    expect(await textsOf(file.bytes)).toEqual(['LETTER-PAGE-1', 'LETTER-PAGE-2']);
    // Nothing kept in the browser contains it either.
    const stored = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => { const r = indexedDB.open('crayonpdf'); r.onsuccess = () => resolve(r.result); });
      const all = await Promise.all(['jobs', 'files'].map((name) => new Promise((resolve) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); })));
      return JSON.stringify([all, { ...localStorage }]);
    });
    expect(stored).toContain('locked.pdf');
    expect(stored).not.toMatch(/crayon"/i);
  });

  test('a file that isn’t locked is refused', async ({ page }) => {
    await openTool(page, 'unlock', ['report.pdf']);
    await expect(page.getByRole('alert')).toContainText('“report.pdf” isn’t locked.');
    await page.getByLabel('Password', { exact: true }).fill('x');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Unlock PDF' })).toBeDisabled();
  });
});
