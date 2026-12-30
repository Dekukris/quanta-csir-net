import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const link = { name: /Get the Android app/ };
test.use({ serviceWorkers: 'allow' });

const skipIntro = () => localStorage.setItem('crayonpdf.introSeen', 'yes');

test('phones are offered the Android app, and get the real file even once the site is saved offline', async ({ page, isMobile }) => {
  await page.addInitScript(skipIntro);
  await page.goto('./');
  if (!isMobile) {
    await expect(page.getByText(/^CrayonPDF \d/)).toBeVisible();
    await expect(page.getByRole('link', link)).toHaveCount(0);
    return;
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const saving = page.waitForEvent('download');
  await page.getByRole('link', link).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe('CrayonPDF.apk');
  expect(readFileSync(await file.path()).equals(readFileSync('public/crayonpdf.apk'))).toBe(true);
  // Typed in or tapped in a chat, the address must reach the file too, not the saved home page.
  const again = page.waitForEvent('download');
  await page.goto('./crayonpdf.apk').catch(() => {}); // a download ends the navigation
  await again;
});

test('Android phones see how to get into “Open with”', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.addInitScript(skipIntro);
  await page.goto('./');
  const card = page.getByRole('region', { name: 'Android app' });
  const saving = page.waitForEvent('download');
  await card.getByRole('link', { name: 'Download the Android app' }).click();
  expect((await saving).suggestedFilename()).toBe('CrayonPDF.apk');
  await card.getByRole('button', { name: 'Hide this' }).click();
  await expect(card).toHaveCount(0);
  await page.addInitScript(() => { localStorage.removeItem('crayonpdf.androidCard'); Object.assign(navigator, { getInstalledRelatedApps: async () => [{ platform: 'play' }] }); });
  await page.reload();
  await expect(card.getByText('The Android app is on this phone')).toBeVisible();
});

test('the Android app doesn’t offer itself', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.addInitScript(skipIntro);
  await page.addInitScript(() => Object.defineProperty(document, 'referrer', { value: 'android-app://in.zeromoonlabs.crayonpdf/' }));
  await page.goto('./');
  await expect(page.getByText(/^CrayonPDF \d/)).toBeVisible();
  await expect(page.getByRole('link', link)).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Android app' })).toHaveCount(0);
});
