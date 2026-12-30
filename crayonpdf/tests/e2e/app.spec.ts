import AxeBuilder from '@axe-core/playwright';
import { bytesOf } from '../unit/helpers';
import { expect, fileInput, fixturePath, openTool, runAndLeave, test } from './helpers';

test.describe('First visit', () => {
  test.use({ intro: true });

  test('the intro has three cards, can be skipped, and stays away afterwards', async ({ page }) => {
    await page.goto('/');
    const intro = page.getByRole('dialog');
    await expect(intro).toContainText('1 of 3');
    await intro.getByRole('button', { name: 'Next' }).click();
    await expect(intro).toContainText('2 of 3');
    await intro.getByRole('button', { name: 'Skip' }).click();
    await expect(intro).toBeHidden();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(intro).toBeHidden();
    await page.getByRole('button', { name: 'Show the intro' }).click();
    await expect(intro).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(intro).toBeHidden();
  });
});

test.describe('Home', () => {
  test('search finds tools by what people call things', async ({ page }) => {
    await page.goto('/');
    const search = page.getByRole('searchbox', { name: 'Search tools' });
    await search.fill('combine');
    await expect(page.getByRole('navigation', { name: 'Tools' }).getByRole('link')).toHaveText([/Merge PDF/]);
    await search.fill('zebra');
    await expect(page.getByText('No tool matches “zebra”')).toBeVisible();
  });

  test('opening a PDF reads it, and a photo asks what to do', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles(fixturePath('photo.jpg'));
    await expect(page.getByText('Now pick what to do with it.')).toBeVisible();
    await expect(page.getByRole('link', { name: /Merge PDF/ })).toBeHidden(); // can't use a photo
    await page.getByRole('link', { name: /Resize image/ }).click();
    await expect(page.getByRole('button', { name: 'Resize image' })).toBeEnabled();
    await page.getByRole('link', { name: 'CrayonPDF home' }).click();
    await expect(page.getByRole('heading', { name: 'Your PDF buddy' })).toBeVisible();
    await fileInput(page).setInputFiles(fixturePath('report.pdf'));
    await expect(page.getByRole('dialog', { name: 'report.pdf' })).toBeVisible();
  });

  test('files dropped on the page are carried into the chosen tool', async ({ page }) => {
    await page.goto('/');
    const data = await page.evaluateHandle((bytes) => {
      const blob = new Blob([new Uint8Array(bytes)]);
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], 'one.pdf', { type: 'application/pdf' }));
      transfer.items.add(new File([blob], 'two.pdf', { type: 'application/pdf' }));
      return transfer;
    }, [...bytesOf('letter.pdf')]);
    await page.dispatchEvent('body', 'dragenter', { dataTransfer: data });
    await expect(page.getByText('Drop, then pick a tool')).toBeVisible();
    await page.dispatchEvent('body', 'drop', { dataTransfer: data });
    await page.getByRole('link', { name: /Merge PDF/ }).click();
    await expect(page.getByTestId('file-row')).toHaveCount(2);
  });

  test('the theme can be switched and is remembered', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Use dark theme' }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('Accessibility', () => {
  const screens: [string, string, string[]][] = [
    ['home', '', []],
    ['merge', 'merge', ['report.pdf', 'locked.pdf']],
    ['split', 'split', ['report.pdf']],
    ['jpg-to-pdf', 'jpg-to-pdf', ['photo.jpg', 'logo.png']],
    ['pdf-to-jpg', 'pdf-to-jpg', ['report.pdf']],
    ['compress', 'compress', ['photos.pdf', 'report.pdf']],
    ['resize', 'resize', ['photo.jpg']],
    ['scan', 'scan', ['desk.jpg', 'photo.jpg']],
    ['jobs', 'jobs', []],
    ['edit', 'edit', ['report.pdf']],
    ['signature', 'edit', ['report.pdf']],
    ['edit-save', 'edit', ['report.pdf']],
    ['edit-more', 'edit', ['report.pdf']],
    ['edit-text', 'edit', ['report.pdf']],
    ['edit-picture', 'edit', ['report.pdf']],
    ['protect', 'protect', ['report.pdf']],
    ['unlock', 'unlock', ['locked.pdf', 'report.pdf']],
    ['news', '', []],
    ['feedback', '', []],
    ['view', 'view', ['report.pdf']],
    ['view-search', 'view', ['report.pdf']],
    ['view-files', 'view', ['report.pdf', 'letter.pdf']],
    ['view-tools', 'view', ['report.pdf']],
    ['view-look', 'view', ['report.pdf']],
    ['view-print', 'view', ['report.pdf']],
    ['view-password', 'view', ['locked.pdf']],
    ['toast', 'resize', ['photo.jpg']],
    ['office-to-pdf', 'office-to-pdf', ['letter.docx', 'slides.pptx']],
    ['pdf-to-office', 'pdf-to-office', ['report.pdf', 'locked.pdf']],
  ];
  for (const scheme of ['light', 'dark'] as const) {
    for (const [name, route, files] of screens) {
      // Only the build with a server can take feedback.
      test(`${name === 'feedback' ? '@server ' : ''}${name} has no axe violations and full-size targets (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await openTool(page, route, files);
        if (name.startsWith('view') && name !== 'view-password') await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
        else if (name === 'view-password') await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
        else if (route === 'edit') {
          await expect(page.getByTestId('page-picture')).toBeVisible();
          if (!(await page.getByTestId('page-tile').first().isVisible())) await page.getByRole('button', { name: /Organise pages/ }).click();
          await expect(page.getByTestId('page-thumb').first()).toBeVisible();
        } else if (files.some((f) => f.endsWith('.pdf'))) await expect(page.getByTestId(['compress', 'pdf-to-office', 'protect', 'unlock'].includes(name) ? 'file-row' : 'page-thumb').first()).toBeVisible();
        if (name === 'scan') await expect(page.getByTestId('scan-preview')).toHaveCount(2);
        if (name === 'edit') {
          await page.getByRole('button', { name: 'Add text', exact: true }).click();
          await page.getByRole('button', { name: 'Put it in the middle' }).click();
          await page.keyboard.type('Hello');
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('handle')).toBeVisible();
        }
        if (name === 'edit-text') {
          await page.getByRole('button', { name: 'Edit text', exact: true }).click();
          await page.getByTestId('run').click();
          await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
        }
        if (name === 'edit-picture') {
          const choosing = page.waitForEvent('filechooser');
          await page.getByRole('button', { name: 'Picture', exact: true }).click();
          await (await choosing).setFiles(fixturePath('photo.jpg'));
          await expect(page.getByTestId('turn-handle')).toBeVisible();
        }
        if (name === 'protect') await page.getByLabel('New password').fill('short');
        if (name === 'signature') await page.getByRole('button', { name: 'Sign', exact: true }).click();
        if (name === 'edit-save') {
          await page.getByRole('button', { name: 'Turn page' }).click();
          await page.getByRole('button', { name: 'Save', exact: true }).click();
          await page.getByRole('button', { name: 'Save PDF' }).click();
          await expect(page.getByRole('region', { name: 'Keep going' })).toBeVisible();
        }
        if (name === 'edit-more') await page.getByRole('button', { name: 'More', exact: true }).click();
        if (name === 'view-files') await page.getByRole('button', { name: /^Open files/ }).click();
        if (name === 'view-tools') await page.getByRole('button', { name: 'Tools', exact: true }).click();
        if (name === 'view-look') await page.getByRole('button', { name: 'How it looks' }).click();
        if (name === 'unlock') await expect(page.getByText('isn’t locked')).toBeVisible();
        if (name === 'view-search') {
          await page.getByRole('button', { name: 'Search', exact: true }).click();
          await page.getByLabel('Search this PDF').fill('page');
          await expect(page.getByText('1 of 5')).toBeVisible();
        }
        if (name === 'view-print') {
          await page.getByRole('button', { name: 'Print' }).click();
          await page.getByText('Pick', { exact: true }).click();
          await page.getByText('More options').click();
        }
        if (name === 'news') await page.getByRole('button', { name: 'What’s new' }).click();
        if (name === 'feedback') await page.getByRole('button', { name: 'Send feedback' }).click();
        if (['news', 'feedback', 'signature'].includes(name)) await expect(page.getByRole('dialog').last()).toBeVisible();
        if (name === 'toast') {
          await expect(page.getByRole('button', { name: 'Resize image' })).toBeEnabled();
          await runAndLeave(page, 'Resize image');
          await expect(page.getByTestId('toast')).toBeVisible();
        }
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ; ')}`)).toEqual([]);

        // Links inside a PDF are as big as the document makes them.
        const small = await page.locator('button:visible:not(.sr-only):not([data-pdf-link]), a:visible:not([data-pdf-link]), label:has(input):visible, input[type=search]:visible, select:visible, textarea:visible:not([data-writing])').evaluateAll((all) =>
          all.map((el) => ({ box: el.getBoundingClientRect(), text: el.textContent || el.getAttribute('aria-label') }))
            .filter(({ box }) => box.width > 1 && (box.height < 43.9 || box.width < 43.9))
            .map(({ box, text }) => `${text} ${box.width}x${box.height}`),
        );
        expect(small).toEqual([]);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  }

  test('a split can be done with the keyboard alone', async ({ page }) => {
    await page.goto('/');
    const link = page.getByRole('link', { name: /Split PDF/ });
    await page.getByRole('searchbox').focus();
    for (let i = 0; i < 10 && !(await link.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    expect(await link.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Split PDF' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Choose PDFs' })).toBeVisible();
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Choose PDFs' })).toBeFocused();
    await page.keyboard.press('Enter');
    await (await chooser).setFiles(fixturePath('report.pdf'));
    await expect(page.getByRole('button', { name: 'Make 1 file' })).toBeEnabled();
    const radio = page.getByRole('radio', { name: 'Pick pages' });
    for (let i = 0; i < 12 && !(await radio.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    // Pages are one stop, before the settings, with the arrow keys to move between them.
    const pages = page.getByRole('list', { name: 'Page previews' });
    await pages.getByRole('button', { name: 'Page 1' }).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Pages', { exact: true })).toHaveValue('2');
    await page.keyboard.press('Tab');
    await expect(radio).toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Tab'); // picture quality
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Make 5 files' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('5 files ready')).toBeVisible();
  });

  test('reduced motion stops every animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('link', { name: /Merge PDF/ })).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('a crash inside a tool offers a retry and leaves the app standing', async ({ page }) => {
    await page.goto('/');
    await page.route('**/assets/SplitTool-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export default () => { if (!window.fixed) throw new Error("boom"); return "Recovered"; }' }));
    page.removeAllListeners('console');
    page.removeAllListeners('pageerror');
    await page.getByRole('link', { name: /Split PDF/ }).click();
    await expect(page.getByRole('alert')).toContainText('This tool stopped working.');
    await page.evaluate(() => Object.assign(window, { fixed: true }));
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Recovered')).toBeVisible();
    await page.getByRole('link', { name: 'All tools' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
