import { expect, openTool, test } from './helpers';

// Phones that never update "Android System WebView" lack these, and pdf.js counts on them.
const REMOVE = `delete Promise.withResolvers; delete Array.prototype.toReversed; delete ArrayBuffer.prototype.transfer; delete ArrayBuffer.prototype.transferToFixedLength;
delete Response.prototype.bytes; delete Blob.prototype.bytes;\n`;
// Playwright can't reach a worker's own worker, so the drawing one passes this on to the reading one.
const PASS_ON = `const Real = self.Worker; self.Worker = class extends Real { constructor(url, options) {
  const ask = new XMLHttpRequest(); ask.open('GET', url, false); ask.send();
  super(URL.createObjectURL(new Blob([${JSON.stringify(REMOVE)}, ask.responseText], { type: 'text/javascript' })), options);
  console.log('passed on');
} };\n`;

test('a PDF opens and draws in a browser from 2023', async ({ page, context }) => {
  let passedOn = false;
  page.on('console', (message) => (passedOn ||= message.text() === 'passed on'));
  await context.route(/\.worker-[\w-]+\.js$/, async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ response: answer, body: REMOVE + PASS_ON + (await answer.text()) });
  });
  await page.addInitScript(REMOVE);
  await openTool(page, 'view', ['report.pdf']);
  await expect(page.locator('canvas[data-drawn]').first()).toBeVisible();
  const ink = () => page.locator('canvas[data-drawn]').first().evaluate((canvas: HTMLCanvasElement) => {
    const copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d')!;
    copy.drawImage(canvas, 0, 0);
    const { data } = copy.getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 128 && data[i + 3]! > 128) dark++;
    return dark;
  });
  await expect.poll(ink).toBeGreaterThan(50);
  expect(passedOn).toBe(true);
});
