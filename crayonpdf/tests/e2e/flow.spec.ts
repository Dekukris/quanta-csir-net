import type { Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { download, expect, fileInput, fixturePath, openTool, test, textsOf } from './helpers';

const drawn = 'canvas[data-drawn]';
const pick = (page: Page, name: string) => page.getByRole('group', { name: 'Editing tools' }).getByRole('button', { name, exact: true }).click();
const screen = (page: Page) => page.locator('[data-screen]');

test.describe('Several PDFs open at once', () => {
  test('all stay open, one in front, and each remembers its page', async ({ page }) => {
    await openTool(page, 'view', ['report.pdf', 'letter.pdf', 'photos.pdf']);
    await expect(page.getByRole('dialog', { name: 'report.pdf' })).toBeVisible();
    await expect(page.locator(drawn).first()).toBeVisible();
    await page.getByLabel('Page, of 5').fill('4');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Page, of 5')).toHaveValue('4');
    await page.waitForTimeout(600); // remembered once scrolling settles
    await page.getByRole('button', { name: 'Open files: 3' }).click();
    await page.getByRole('button', { name: /^letter\.pdf/ }).click();
    await expect(page.getByRole('dialog', { name: 'letter.pdf' })).toBeVisible();
    await page.reload(); // still there
    await expect(page.getByRole('dialog', { name: 'letter.pdf' })).toBeVisible();
    await page.getByRole('button', { name: 'Open files: 3' }).click();
    await page.getByRole('button', { name: /^report\.pdf/ }).click();
    await expect(page.getByLabel('Page, of 5')).toHaveValue('4');
    await page.getByRole('button', { name: 'Open files: 3' }).click();
    await page.getByRole('button', { name: 'Close report.pdf' }).click();
    await expect(page.getByRole('dialog', { name: 'letter.pdf' })).toBeVisible();
    // Closing the sheet leaves the reader alone, and closing the reader leaves the files open.
    await page.getByRole('button', { name: 'Open files: 2' }).click();
    await page.getByRole('dialog', { name: 'Open files' }).getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Open PDFs' }).getByRole('link')).toHaveCount(2);
  });

  test('two windows share the same open files', async ({ page, context }) => {
    await openTool(page, 'view', ['report.pdf']);
    await expect(page.getByRole('button', { name: 'Open files: 1' })).toBeVisible();
    await page.waitForTimeout(300);
    const other = await context.newPage();
    await other.goto('/#/view');
    await other.getByTestId('file-input').setInputFiles(fixturePath('letter.pdf'));
    await expect(other.getByRole('button', { name: 'Open files: 2' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open files: 2' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'report.pdf' })).toBeVisible();
  });
});

test.describe('From one tool to the next', () => {
  test('read, edit, save, compress, and back, without choosing the file again', async ({ page }) => {
    await openTool(page, 'view', ['report.pdf']);
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(page.getByTestId('page-picture')).toBeVisible();
    await pick(page, 'Tick');
    await page.getByTestId('stage').click({ position: { x: 90, y: 180 } });
    await expect(page.getByTestId('item')).toHaveAccessibleName('Tick');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Save PDF' }).click();
    await page.getByRole('region', { name: 'Keep going' }).getByRole('button', { name: /Compress PDF/ }).click();
    await expect(screen(page).getByTestId('file-row')).toContainText('report-edited.pdf');
    await screen(page).getByRole('button', { name: 'Compress PDF' }).click();
    await expect(screen(page).getByRole('region', { name: 'Result', exact: true })).toBeVisible();
    // The result can be read here, and going back finds everything as it was.
    await screen(page).getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.getByRole('dialog', { name: /compressed/ })).toBeVisible();
    await page.goBack();
    await expect(screen(page).getByRole('region', { name: 'Result', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'Editing report.pdf' })).toBeVisible();
    await expect(page.getByTestId('item')).toHaveCount(1);
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'report.pdf', exact: true })).toBeVisible();
  });

  test('changing an option lets the work finish and keeps what it made', async ({ page }) => {
    await openTool(page, 'resize', ['photo.jpg']);
    await page.getByRole('button', { name: 'Resize image' }).click();
    await expect(page.getByRole('region', { name: 'Result', exact: true })).toBeVisible();
    await page.getByLabel('Width').fill('120');
    await expect(page.getByRole('button', { name: 'Resize image' })).toBeVisible();
    await page.getByText('Your last result').click();
    await expect(page.getByRole('region', { name: 'Earlier result' }).getByRole('button', { name: 'Download', exact: true })).toBeVisible();
  });

  test('a tool keeps its files and settings while you’re elsewhere', async ({ page }) => {
    await openTool(page, 'split', ['report.pdf']);
    await page.getByRole('textbox', { name: 'Pages' }).fill('2-3');
    await page.getByRole('link', { name: 'All tools' }).click();
    await page.getByRole('link', { name: /Merge PDF/ }).click();
    await screen(page).getByRole('button', { name: 'report.pdf' }).click(); // already open? then one tap
    await expect(screen(page).getByTestId('file-row')).toHaveCount(1);
    await page.getByRole('link', { name: 'All tools' }).click();
    await page.getByRole('link', { name: /Split PDF/ }).click();
    await expect(page.getByRole('textbox', { name: 'Pages' })).toHaveValue('2-3');
  });

  test('a file opened with its password works in the other tools', async ({ page }) => {
    await openTool(page, 'view', ['locked.pdf']);
    await page.getByLabel('Password', { exact: true }).fill('crayon');
    await page.keyboard.press('Enter');
    await expect(page.locator(drawn).first()).toBeVisible();
    await page.getByRole('button', { name: 'Tools', exact: true }).click();
    await page.getByRole('dialog', { name: 'Do more with this PDF' }).getByRole('button', { name: 'Split PDF' }).click();
    await expect(page.getByText('this is an unlocked copy')).toBeVisible();
    await page.getByRole('button', { name: 'Make 1 file' }).click();
    const file = await download(page, page.getByRole('button', { name: 'Download', exact: true }));
    expect(await textsOf(file.bytes)).toEqual(['LETTER-PAGE-1']);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(stored).not.toContain('crayon"');
  });
});

for (const [tool, button] of [['merge', 'Merge PDFs'], ['split', 'Make 1 file'], ['compress', 'Compress PDF']] as const) {
  test(`${tool} takes a locked file once its password is typed`, async ({ page }) => {
    await openTool(page, tool, ['locked.pdf']);
    await page.getByLabel('Password').fill('crayon');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Password')).toBeHidden();
    await expect(page.getByTestId('file-row')).toContainText('2 pages');
    if (tool === 'merge') await fileInput(page).setInputFiles(fixturePath('letter.pdf'));
    await page.getByRole('button', { name: button }).click();
    await expect(page.getByRole('region', { name: 'Result', exact: true })).toBeVisible();
  });
}

test.describe('More ways to edit', () => {
  const open = async (page: Page) => {
    await openTool(page, 'edit', ['report.pdf']);
    await expect(page.getByTestId('page-picture')).toBeVisible();
  };
  const saved = async (page: Page) => {
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Save PDF' }).click();
    return (await download(page, page.getByRole('region', { name: 'Result', exact: true }).getByRole('button', { name: 'Download', exact: true }))).bytes;
  };

  test('highlight, underline and strike follow the words', async ({ page }) => {
    await open(page);
    const stage = page.getByTestId('stage');
    const size = (await stage.boundingBox())!;
    for (const [tool, name] of [['Highlight', 'Highlight'], ['Underline', 'Underline'], ['Strike', 'Strikethrough']] as const) {
      await pick(page, tool);
      await page.waitForTimeout(300); // the words are read when first needed
      await stage.click({ position: { x: size.width * 0.3, y: size.height * 0.15 } });
      const item = page.getByTestId('item').last();
      await expect(item).toHaveAccessibleName(name);
    }
    // One tap took the whole word, not a box around the finger.
    const box = (await page.getByTestId('item').first().locator('path').boundingBox())!;
    expect(box.width / size.width).toBeGreaterThan(0.4);
    expect(box.width / size.width).toBeLessThan(0.7);
    expect(box.x - size.x).toBeGreaterThan(size.width * 0.05);
  });

  test('form marks, date, white-out, eraser, picture, page numbers and a watermark', async ({ page }) => {
    await open(page);
    const stage = page.getByTestId('stage');
    const items = page.getByTestId('item');
    await pick(page, 'Cross');
    await stage.click({ position: { x: 90, y: 170 } });
    await pick(page, 'Dot');
    await stage.click({ position: { x: 130, y: 170 } });
    await expect(items).toHaveCount(2);
    await pick(page, 'Eraser');
    await stage.click({ position: { x: 90, y: 170 } });
    await expect(items).toHaveCount(1);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(items).toHaveCount(2);
    await pick(page, 'Date');
    await stage.click({ position: { x: 90, y: 200 } });
    await page.keyboard.press('Escape');
    await expect(items.last()).toHaveAccessibleName(new RegExp(String(new Date().getFullYear())));
    await page.getByRole('button', { name: 'Bold' }).click();
    await expect(items.last().locator('text')).toHaveAttribute('font-weight', '700');
    await page.getByRole('group', { name: 'Editing tools' }).getByTestId('file-input').setInputFiles(fixturePath('logo.png'));
    await expect(items.last()).toHaveAccessibleName('Picture');
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('button', { name: 'Number the pages' }).click();
    await expect(items.last()).toHaveAccessibleName('Text: 1 / 5');
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByLabel('Watermark on every page').fill('COPY');
    await page.getByRole('button', { name: 'Add watermark' }).click();
    const bytes = await saved(page);
    const texts = await textsOf(bytes);
    expect(texts).toHaveLength(5);
    texts.forEach((t, i) => {
      expect(t).toContain(`${i + 1} / 5`);
      expect(t).toContain('COPY');
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(5);
  });

  test('a signature can be kept on the device, and deleted', async ({ page }) => {
    await open(page);
    await pick(page, 'Sign');
    const pad = (await page.getByTestId('signature-pad').boundingBox())!;
    await page.mouse.move(pad.x + 40, pad.y + 90);
    await page.mouse.down();
    await page.mouse.move(pad.x + 160, pad.y + 40, { steps: 5 });
    await page.mouse.up();
    await page.getByText('Keep it on this device').click();
    await page.getByRole('button', { name: 'Add to page' }).click();
    await expect(page.getByTestId('item')).toHaveCount(1);
    await page.waitForTimeout(600);
    await page.reload();
    await page.getByRole('button', { name: 'Carry on' }).click();
    await expect(page.getByTestId('page-picture')).toBeVisible();
    await pick(page, 'Sign');
    await page.getByRole('button', { name: 'Use signature 1' }).click();
    await expect(page.getByTestId('item')).toHaveCount(2);
    await pick(page, 'Sign');
    await page.getByRole('button', { name: 'Delete signature 1' }).click();
    await expect(page.getByRole('list', { name: 'Kept on this device' })).toBeHidden();
  });
});

test('each scanned page can have its own look and be turned', async ({ page }) => {
  await openTool(page, 'scan', ['desk.jpg', 'photo.jpg']);
  await expect(page.getByTestId('scan-preview')).toHaveCount(2);
  const width = async () => (await page.getByRole('img', { name: 'Preview of desk.jpg' }).evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight));
  expect(await width()).toBeLessThan(1);
  await page.getByRole('button', { name: 'Turn desk.jpg' }).click();
  await expect.poll(width).toBeGreaterThan(1);
  await page.getByRole('combobox', { name: 'Look of photo.jpg' }).selectOption('original');
  await expect(page.getByRole('radio', { name: 'Doc' })).not.toBeChecked(); // no longer the look of them all
  await page.getByRole('button', { name: 'Make PDF' }).click();
  await expect(page.getByRole('region', { name: 'Keep going' }).getByRole('button', { name: /Edit PDF/ })).toBeVisible();
});
