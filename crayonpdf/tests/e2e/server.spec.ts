import JSZip from 'jszip';
import { download, expect, fixturePath, openTool, test, textsOf } from './helpers';

const downloadButton = { name: 'Download', exact: true } as const;

test.describe('Office conversions @server', () => {
  test.use({ server: 'used' });

  test('Word to PDF says up front what happens to the file, and keeps the text', async ({ page }) => {
    await openTool(page, 'office-to-pdf', ['letter.docx']);
    await expect(page.getByText('Your file is deleted after 1 hour, or as soon as you have the result.')).toBeVisible();
    const sent = page.waitForRequest((r) => r.method() === 'PUT');
    const deleted = page.waitForRequest((r) => r.method() === 'DELETE');
    await page.getByRole('button', { name: 'Make PDF' }).click();
    const file = await download(page, page.getByRole('button', downloadButton));
    expect(file.name).toBe('letter.pdf');
    expect((await textsOf(file.bytes))[0]).toContain('WORD-FIXTURE-TEXT');
    expect((await sent).url()).not.toContain('letter');
    const gone = await page.request.get((await deleted).url());
    expect(await gone.json()).toEqual({ status: 'gone' });
  });

  test('a mixed batch keeps the good files and explains the bad one', async ({ page }) => {
    await openTool(page, 'office-to-pdf', ['letter.doc', 'locked.docx', 'slides.pptx']);
    await page.getByRole('button', { name: 'Make 3 PDFs' }).click();
    await expect(page.getByRole('alert')).toContainText('“locked.docx” is password-protected');
    const zip = await JSZip.loadAsync((await download(page, page.getByRole('button', { name: 'Download all as ZIP' }))).bytes);
    expect(Object.keys(zip.files).sort()).toEqual(['letter.pdf', 'slides.pdf']);
  });

  test('PDF to Word and PowerPoint is marked best effort', async ({ page }) => {
    await openTool(page, 'pdf-to-office', ['report.pdf']);
    await expect(page.getByText('Best effort.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Make Word file' }).click();
    const word = await download(page, page.getByRole('button', downloadButton));
    expect(word.name).toBe('report.docx');
    expect(await (await JSZip.loadAsync(word.bytes)).file('word/document.xml')!.async('string')).toContain('REPORT');
    await page.getByText('PowerPoint', { exact: true }).click();
    await page.getByRole('button', { name: 'Make PowerPoint file' }).click();
    const slides = await download(page, page.getByRole('button', downloadButton));
    expect((await JSZip.loadAsync(slides.bytes)).file('ppt/slides/slide5.xml')).toBeTruthy();
  });

  test('a password-protected PDF is refused before anything is sent', async ({ page }) => {
    let sent = 0;
    page.on('request', (r) => r.method() === 'PUT' && sent++);
    await openTool(page, 'pdf-to-office', ['locked.pdf']);
    await expect(page.getByRole('alert')).toContainText('password-protected');
    await expect(page.getByRole('button', { name: 'Make Word file' })).toBeDisabled();
    expect(sent).toBe(0);
  });

  test('a refresh in the middle carries on without sending the file again', async ({ page }) => {
    let sent = 0;
    page.on('request', (r) => r.method() === 'PUT' && sent++);
    // Hold back the answers for a moment, so the refresh always lands while the job is on the server.
    let hold = true;
    await page.route('**/api/jobs/*', (route) => (hold && route.request().method() === 'GET' && sent > 0 ? route.fulfill({ json: { status: 'running' } }) : route.continue()));
    await openTool(page, 'office-to-pdf', ['letter.docx']);
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(page.getByText('Converting')).toBeVisible();
    await page.waitForTimeout(300); // the autosave
    hold = false;
    await page.goto('/#/jobs');
    await page.reload();
    await expect(page.getByTestId('finished-job')).toContainText('Office to PDF: letter.docx', { timeout: 15_000 });
    expect(sent).toBe(1);
  });

  test('cancelling removes the file from the server', async ({ page }) => {
    await openTool(page, 'office-to-pdf', ['slides.ppt']);
    const deleted = page.waitForRequest((r) => r.method() === 'DELETE');
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(page.getByText('Converting')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect.poll(async () => (await page.request.get((await deleted).url())).json()).toEqual({ status: 'gone' });
    await expect(page.getByRole('button', { name: 'Make PDF' })).toBeEnabled();
  });
});

test.describe('Without a connection @server', () => {
  test.use({ server: 'unreliable' });

  test('a conversion waits, other tools keep working, and it finishes by itself', async ({ page, context }) => {
    await openTool(page, 'resize', ['photo.jpg']); // loads the tool before the connection goes
    await openTool(page, 'office-to-pdf', ['letter.docx']);
    await expect(page.getByRole('button', { name: 'Make PDF' })).toBeVisible();
    await context.setOffline(true);
    await expect(page.getByText('The conversion server can’t be reached right now.')).toBeVisible();
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(page.getByText('You’re offline. This will carry on when you’re back.')).toBeVisible();

    await page.evaluate(() => (location.hash = '#/resize'));
    await page.getByTestId('file-input').first().setInputFiles(fixturePath('photo.jpg'));
    await expect(page.getByLabel('Width')).toHaveValue('900');
    await context.setOffline(false);
    await page.getByRole('link', { name: /^Jobs/ }).click();
    await expect(page.getByTestId('finished-job')).toContainText('letter.docx', { timeout: 15_000 });
  });

  test('a server that is down is explained, and the job starts when it’s back', async ({ page }) => {
    let up = false;
    await page.route('**/api/**', (route) => (up ? route.continue() : route.fulfill({ status: 502, body: 'Bad gateway' })));
    await openTool(page, 'office-to-pdf', ['letter.docx']);
    await expect(page.getByText('The conversion server can’t be reached right now.')).toBeVisible();
    await page.getByRole('button', { name: 'Make PDF' }).click();
    await expect(page.getByText('Can’t reach the server.')).toBeVisible();
    up = true;
    await expect(page.getByText('Your file is ready')).toBeVisible({ timeout: 15_000 });
  });
});

test.describe('Unlock PDF @server', () => {
  test.use({ server: 'used' });
  test('the password travels outside the address, and the file comes back open', async ({ page }) => {
    await openTool(page, 'unlock', ['locked.pdf']);
    await expect(page.getByText('The password is sent with your file')).toBeVisible();
    const sent = page.waitForRequest((r) => r.method() === 'PUT');
    await page.getByLabel('Password', { exact: true }).fill('crayon');
    await page.getByRole('button', { name: 'Unlock PDF' }).click();
    expect(await textsOf((await download(page, page.getByRole('button', downloadButton))).bytes)).toEqual(['LETTER-PAGE-1', 'LETTER-PAGE-2']);
    expect((await sent).url()).not.toContain('crayon');
  });
});
