import type { Page } from '@playwright/test';
import { bytesOf } from '../unit/helpers';
import { download, expect, fileInput, fixturePath, openTool, runAndLeave, test, textsOf } from './helpers';

const downloadButton = { name: 'Download', exact: true } as const;

test.describe('Offline', () => {
  test.use({ serviceWorkers: 'allow', server: 'unreliable' });
  const saved = (page: Page) => page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    // Claimed and fully saved, not merely registered.
    while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50));
  });

  test('after one visit, tools never opened before work without a connection', async ({ page, context }) => {
    await page.goto('/');
    await saved(page);
    await context.setOffline(true);
    await expect(page.getByText('You’re offline.')).toBeVisible();
    await page.reload();
    await page.getByRole('link', { name: /Merge PDF/ }).click();
    await expect(page.locator('[data-screen]')).toBeVisible();
    await fileInput(page).setInputFiles(['report.pdf', 'letter.pdf'].map(fixturePath));
    await page.getByRole('button', { name: /^Merge/ }).click();
    const merged = await download(page, page.getByRole('button', downloadButton));
    expect(await textsOf(merged.bytes)).toHaveLength(7);

    // The one that needs pdf.js, its fonts and its decoders.
    await page.goto('/#/pdf-to-jpg');
    await expect(page.locator('[data-screen]')).toBeVisible();
    await fileInput(page).setInputFiles(fixturePath('report.pdf'));
    await page.getByRole('button', { name: 'Make 5 JPGs' }).click();
    await expect(page.getByText('5 files ready')).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText('You’re offline.')).toBeHidden();
  });

  test('can be installed', async ({ page, isMobile }) => {
    await page.goto('/');
    const manifest = await page.evaluate(async () => (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json());
    expect(manifest).toMatchObject({ name: 'CrayonPDF', display: 'standalone', start_url: './' });
    for (const icon of manifest.icons) expect((await page.request.get(`/${icon.src}`)).headers()['content-type']).toBe('image/png');
    // The browser decides when to offer it, so stand in for that.
    await page.evaluate(() => window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: () => Promise.resolve(Object.assign(window, { asked: true })) })));
    // Android phones get the real app instead, which can also be in "Open with".
    if (isMobile) return expect(page.getByRole('button', { name: 'Install the app' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Install the app' }).click();
    expect(await page.evaluate(() => (window as { asked?: boolean }).asked)).toBe(true);
  });
});

test.describe('When a job finishes', () => {
  /** Pretend permission hasn't been decided, record what's shown, and allow hiding the tab. */
  const fakeNotifications = (page: Page) => page.addInitScript(() => {
    const log = { asked: 0, shown: [] as string[], hidden: false };
    class Fake {
      static permission = 'default';
      static requestPermission = async () => { log.asked++; return (Fake.permission = 'granted'); };
      onclick = null;
      constructor(title: string, { body }: { body: string }) { log.shown.push(`${title}: ${body}`); }
      close() {}
    }
    Object.assign(window, { Notification: Fake, log });
    Object.defineProperty(document, 'hidden', { get: () => log.hidden });
  });
  const log = (page: Page) => page.evaluate(() => (window as unknown as { log: { asked: number; shown: string[] } }).log);
  const resize = async (page: Page) => {
    await openTool(page, 'resize', ['photo.jpg']);
    await page.getByRole('button', { name: 'Resize image' }).click();
  };

  test('a pop-up offers Download and Open, then leaves', async ({ page }) => {
    await page.clock.install();
    await resize(page);
    await expect(page.getByText('Your file is ready')).toBeVisible();
    await expect(page.getByTestId('toast')).toBeHidden(); // the screen has it already
    await page.getByLabel('Width').fill('200');
    await runAndLeave(page, 'Resize image');
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('photo.jpg');
    await page.clock.runFor(2000);
    const file = await download(page, toast.getByRole('button', { name: 'Download photo-resized.jpg' }));
    expect(file.bytes.length).toBeGreaterThan(1000);
    await expect(toast.getByRole('button', { name: 'Open photo-resized.jpg' })).toBeVisible();
    await page.getByRole('heading', { level: 1 }).click();
    await page.clock.runFor(25_000);
    await expect(toast).toBeHidden();
  });

  test('it finds you on another page', async ({ page }) => {
    await openTool(page, 'pdf-to-jpg', ['report.pdf']);
    await page.getByRole('button', { name: 'Make 5 JPGs' }).click();
    await page.getByRole('link', { name: 'CrayonPDF home' }).click();
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('Done: 5 files');
    expect((await download(page, toast.getByRole('button', { name: 'Download ZIP' }))).name).toBe('crayonpdf.zip');
  });

  test('notifications are offered only after a job, and shown only when the tab is hidden', async ({ page }) => {
    await fakeNotifications(page);
    await page.goto('/');
    await expect(page.getByText('Want a notification')).toBeHidden();
    await resize(page);
    await expect(page.getByText('Want a notification')).toBeVisible();
    expect(await log(page)).toMatchObject({ asked: 0, shown: [] });
    await page.getByRole('button', { name: 'Yes, notify me' }).click();
    expect((await log(page)).asked).toBe(1);
    await page.getByLabel('Width').fill('200');
    await page.getByRole('button', { name: 'Resize image' }).click();
    await expect(page.getByText('Your file is ready')).toBeVisible();
    expect((await log(page)).shown).toEqual([]);
    await page.evaluate(() => Object.assign((window as unknown as { log: object }).log, { hidden: true }));
    await page.getByLabel('Width').fill('300');
    await page.getByRole('button', { name: 'Resize image' }).click();
    await expect.poll(async () => (await log(page)).shown).toEqual(['Your file is ready: photo.jpg']);
  });

  test('“No thanks” is final', async ({ page }) => {
    await fakeNotifications(page);
    await resize(page);
    await page.getByRole('button', { name: 'No thanks' }).click();
    await page.reload();
    await openTool(page, 'resize', ['photo.jpg']);
    await expect(page.getByRole('button', { name: 'Resize image' })).toBeEnabled();
    await runAndLeave(page, 'Resize image');
    await expect(page.getByTestId('toast')).toBeVisible();
    await expect(page.getByText('Want a notification')).toBeHidden();
    expect((await log(page)).asked).toBe(0);
  });
});

test.describe('Feedback @server', () => {
  test.use({ server: 'unreliable' });

  test('sends the message, a redrawn screenshot, and exactly what the form says', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Send feedback' }).click();
    const form = page.getByRole('dialog');
    await expect(form.getByRole('button', { name: 'Send', exact: true })).toBeDisabled();
    await form.getByRole('textbox').fill('Great scans!');
    await form.getByTestId('file-input').setInputFiles(fixturePath('logo.png'));
    await expect(form.getByRole('img', { name: 'Your screenshot' })).toBeVisible();
    await expect(form).toContainText(await page.evaluate(() => navigator.userAgent));
    const sent = page.waitForRequest((r) => r.method() === 'POST');
    await form.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(form).toContainText('Your feedback was sent.');
    const body = (await sent).postDataJSON();
    expect(Object.keys(body).sort()).toEqual(['browser', 'message', 'screenshot', 'version']);
    expect(body.screenshot).toMatch(/^data:image\/jpeg/);
    expect(JSON.stringify(body)).not.toContain('logo');
    expect(body.screenshot).not.toContain(Buffer.from(bytesOf('logo.png')).toString('base64').slice(0, 60));
  });

  test('a failed send keeps what was written', async ({ page }) => {
    await page.route('**/api/feedback', (r) => r.fulfill({ status: 502, body: 'Bad gateway' }));
    await page.goto('/');
    await page.getByRole('button', { name: 'Send feedback' }).click();
    await page.getByRole('textbox').fill('Do not lose this');
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Your message is still here.');
    await expect(page.getByRole('textbox')).toHaveValue('Do not lose this');
  });
});

test.describe('News and settings', () => {
  test('What’s new opens by itself once after an update, and never on a first visit', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.evaluate(() => localStorage.setItem('crayonpdf.version', '0.2.0'));
    await page.reload();
    await expect(page.getByRole('dialog', { name: 'What’s new' })).toContainText('Version 0.4.0');
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('remote settings show a banner, pause a tool and hide feedback', async ({ page }) => {
    await page.route('**/config.json', (r) => r.fulfill({ json: { maintenance: 'Conversions are off until 5 pm.', pausedTools: ['split'], flags: { feedback: false } } }));
    await page.goto('/');
    await expect(page.getByText('Conversions are off until 5 pm.')).toBeVisible();
    await expect(page.getByRole('link', { name: /Split PDF/ })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Send feedback' })).toBeHidden();
    await page.goto('/#/split');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Split PDF is paused for now');
  });

  test('a broken settings file changes nothing', async ({ page }) => {
    await page.route('**/config.json', (r) => r.fulfill({ contentType: 'application/json', body: '{oops' }));
    await page.goto('/');
    await page.waitForResponse('**/config.json');
    await expect(page.getByRole('link', { name: /Split PDF/ })).toBeVisible();
  });
});
