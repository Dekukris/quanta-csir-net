import { loadImage } from '@napi-rs/canvas';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { bytesOf, quarters } from '../unit/helpers';
import { download, expect, heavyPdf, openTool, parseSize, test, textsOf } from './helpers';

const downloadButton = { name: 'Download', exact: true } as const;
const estimateOf = async (page: import('@playwright/test').Page) => {
  const line = page.getByTestId('estimate');
  await expect(line).toContainText('About', { timeout: 10_000 });
  return parseSize((await line.textContent())!.split('About')[1]!);
};

test.describe('Compress PDF', () => {
  test('shows an estimate first, then the before and after sizes', async ({ page }) => {
    await openTool(page, 'compress', ['photos.pdf']);
    const guess = await estimateOf(page);
    await page.getByRole('button', { name: 'Compress PDF' }).click();
    await expect(page.getByTestId('size-change')).toContainText(/1\.2 MB → .*% smaller/);
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.name).toBe('photos-compressed.pdf');
    expect(Math.abs(guess / file.bytes.length - 1)).toBeLessThan(0.25);
    expect(await textsOf(file.bytes)).toEqual(Array(3).fill('STAYS-REAL-TEXT'));
  });

  test('hits a target size typed in KB or MB', async ({ page }) => {
    await openTool(page, 'compress', ['photos.pdf']);
    await page.getByText('Target size', { exact: true }).click();
    await page.getByLabel('Largest size').fill('0.2');
    await page.getByLabel('Unit').selectOption('MB');
    await page.getByRole('button', { name: 'Compress PDF' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.bytes.length).toBeLessThanOrEqual(0.2 * 1024 ** 2);
    expect(file.bytes.length).toBeGreaterThan(0.15 * 1024 ** 2);
  });

  test('compresses a batch and zips it', async ({ page }) => {
    await openTool(page, 'compress', ['photos.pdf', 'letter.pdf', 'photos.pdf']);
    await page.getByRole('button', { name: 'Compress 3 PDFs' }).click();
    const zip = await JSZip.loadAsync((await download(page, page.getByRole('button', { name: 'Download all as ZIP' }))).bytes);
    expect(Object.keys(zip.files).sort()).toEqual(['letter-compressed.pdf', 'photos-compressed (2).pdf', 'photos-compressed.pdf']);
  });
});

test.describe('Quality on every export', () => {
  for (const [tool, files, quality] of [
    ['merge', ['photos.pdf', 'report.pdf'], 'Low'], ['split', ['photos.pdf'], 'Low'], ['jpg-to-pdf', ['photo.jpg'], 'Medium'],
    ['pdf-to-jpg', ['report.pdf'], 'Low'], ['resize', ['photo.jpg'], 'Low'], ['scan', ['desk.jpg'], 'Low'],
  ] as const) {
    test(`${tool} offers four levels, and a lower one lowers the estimate`, async ({ page }) => {
      await openTool(page, tool, [...files]);
      const group = page.getByRole('group', { name: /quality/i });
      await expect(group.getByRole('radio')).toHaveCount(4);
      await group.getByText('Original').click();
      const original = await estimateOf(page);
      await group.getByText(quality, { exact: true }).click();
      expect(await estimateOf(page)).toBeLessThan(original);
    });
  }
});

test.describe('Resize image', () => {
  test('resizes by width and converts to WebP', async ({ page }) => {
    await openTool(page, 'resize', ['photo.jpg']);
    await page.getByLabel('Width').fill('300');
    await expect(page.getByText('900 × 600 → 300 × 200')).toBeVisible();
    await page.getByText('WebP', { exact: true }).click();
    await page.getByRole('button', { name: 'Resize image' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.name).toBe('photo-resized.webp');
    const image = await loadImage(Buffer.from(file.bytes));
    expect([image.width, image.height]).toEqual([300, 200]);
  });
  test('typing a width is safe while a slow picture is still opening', async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.createImageBitmap.bind(window) as (source: ImageBitmapSource) => Promise<ImageBitmap>;
      window.createImageBitmap = (async (source: ImageBitmapSource) => {
        await new Promise((r) => setTimeout(r, 800));
        return real(source);
      }) as typeof createImageBitmap;
    });
    await openTool(page, 'resize', ['photo.jpg']);
    await expect(page.getByLabel('Width')).toBeDisabled();
    await page.getByLabel('Width').fill('300');
    await expect(page.getByText('900 × 600 → 300 × 200')).toBeVisible();
    await expect(page.getByLabel('Width')).toHaveValue('300');
  });
  test('gets under a file size', async ({ page }) => {
    await openTool(page, 'resize', ['photo.jpg']);
    await page.getByText('File size', { exact: true }).click();
    await page.getByLabel('Largest size').fill('40');
    await page.getByRole('button', { name: 'Resize image' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.bytes.length).toBeLessThanOrEqual(40 * 1024);
    expect(await quarters(new Blob([file.bytes]))).toEqual(['red', 'green', 'blue', 'yellow']);
  });
});

test.describe('Scan', () => {
  test('crops and straightens a photo of a page', async ({ page }) => {
    await openTool(page, 'scan-to-jpg', ['desk.jpg']); // its address before the two scan tools became one
    await expect(page.getByText('Cropped to the page')).toBeVisible();
    await page.getByText('JPG', { exact: true }).click();
    await page.getByRole('button', { name: 'Make 1 JPG' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(await quarters(new Blob([file.bytes]))).toEqual(['red', 'green', 'blue', 'yellow']);
  });

  test('edges can be adjusted by dragging and by keyboard', async ({ page }) => {
    await openTool(page, 'scan', ['desk.jpg']);
    await page.getByRole('button', { name: /Adjust edges/ }).click();
    const corner = page.getByRole('button', { name: /^Top left corner/ });
    await expect(corner).toHaveAccessibleName(/19% across, 13% down/);
    await corner.focus();
    await page.keyboard.press('ArrowRight');
    await expect(corner).toHaveAccessibleName(/20% across/);
    await page.getByRole('img', { name: 'Your photo' }).hover();
    const box = (await corner.boundingBox())!;
    await page.mouse.move(box.x + 22, box.y + 22);
    await page.mouse.down();
    await page.mouse.move(box.x + 62, box.y + 62, { steps: 5 });
    await page.mouse.up();
    await expect(corner).not.toHaveAccessibleName(/20% across/);
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Edges set by you')).toBeVisible();
  });

  test('takes pages with the camera and makes one PDF', async ({ page }) => {
    await openTool(page, 'scan');
    await page.getByRole('button', { name: 'Use camera' }).click();
    const shoot = page.getByRole('button', { name: 'Take photo' });
    await shoot.click();
    await expect(page.getByText('1 photo added')).toBeVisible();
    await shoot.click();
    await expect(page.getByText('2 photos added')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('radio', { name: 'B&W' }).check({ force: true });
    await page.getByRole('button', { name: 'Make PDF' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect((await PDFDocument.load(file.bytes)).getPageCount()).toBe(2);
  });

  test('says what to do when the camera is blocked', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
    });
    await openTool(page, 'scan');
    await page.getByRole('button', { name: 'Use camera' }).click();
    await expect(page.getByRole('alert')).toContainText('The camera is blocked for this site.');
  });
});

test.describe('Queue and history', () => {
  test('work carries on after leaving the tool, and survives a refresh', async ({ page }) => {
    await page.goto('/#/pdf-to-jpg');
    await page.getByTestId('file-input').first().setInputFiles(await heavyPdf(12));
    await page.getByText('72', { exact: true }).click();
    await page.getByRole('button', { name: 'Make 12 JPGs' }).click();
    await page.getByRole('link', { name: /^My files/ }).click();
    const active = page.getByTestId('active-job');
    await expect(active).toContainText('heavy.pdf');
    // Wait for the autosave, then pull the rug out mid-job.
    await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
      const open = indexedDB.open('crayonpdf');
      open.onsuccess = () => {
        const request = open.result.transaction('jobs').objectStore('jobs').getAll();
        request.onsuccess = () => { resolve(request.result[0]?.status); open.result.close(); };
      };
    }))).toBe('running');
    await page.reload();
    await expect(page.getByTestId('finished-job')).toContainText('12 files', { timeout: 15_000 });
    await expect(active).toHaveCount(0);

    await page.reload();
    await page.getByRole('button', { name: 'Show files' }).click();
    const file = await download(page, page.getByRole('button', { name: 'Download heavy-page-03.jpg' }));
    expect((await loadImage(Buffer.from(file.bytes))).width).toBe(595);
  });

  test('a second tab does not repeat the work', async ({ page, context }) => {
    await page.goto('/#/pdf-to-jpg');
    await page.getByTestId('file-input').first().setInputFiles(await heavyPdf(150));
    await page.getByRole('button', { name: 'Make 150 JPGs' }).click();
    await expect(page.getByRole('progressbar')).toBeVisible();
    await page.waitForTimeout(500);
    const second = await context.newPage();
    await second.goto('/#/jobs');
    await expect(second.getByText('What you make shows up here')).toBeVisible();
    await second.waitForTimeout(700);
    await expect(second.getByTestId('active-job')).toHaveCount(0);
    await second.close();
    await page.getByRole('button', { name: 'Cancel' }).click();
  });

  test('history can be cleared, one by one or all at once', async ({ page }) => {
    await openTool(page, 'resize', ['photo.jpg', 'logo.png']);
    await page.getByRole('button', { name: 'Resize 2 images' }).click();
    await expect(page.getByText('2 files ready')).toBeVisible();
    await openTool(page, 'jobs');
    await expect(page.getByTestId('finished-job')).toContainText('photo.jpg and 1 more');
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(page.getByText('What you make shows up here')).toBeVisible();
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByTestId('finished-job')).toHaveCount(0);
  });

  test('nothing about a job is lost when storage is blocked', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
    await openTool(page, 'resize', ['photo.jpg']);
    await page.getByRole('button', { name: 'Resize image' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.bytes.length).toBeLessThan(bytesOf('photo.jpg').length);
  });
});
