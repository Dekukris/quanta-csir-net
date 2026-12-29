import { createCanvas, loadImage } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { safeScale } from '../../src/lib/processors/codec';
import { estimatePdfToImages, pdfToImages } from '../../src/lib/processors/pdfToImages';
import type { PdfToImagesOptions } from '../../src/lib/types';
import { fixture, renderEnv } from './helpers';

const run = (name: string, options: Partial<PdfToImagesOptions> = {}) =>
  pdfToImages({ file: fixture(name), options: { dpi: 72, quality: 80, pages: '', ...options } }, () => {}, renderEnv);
const load = async (blob: Blob) => loadImage(Buffer.from(await blob.arrayBuffer()));

describe('pdfToImages', () => {
  it.each([72, 150, 300] as const)('renders at %i DPI and records it in the file', async (dpi) => {
    const { outputs } = await run('report.pdf', { dpi, pages: '1' });
    const image = await load(outputs[0]!.blob);
    expect([image.width, image.height]).toEqual([Math.round((400 * dpi) / 72), Math.round((500 * dpi) / 72)]);
    const head = new DataView(await outputs[0]!.blob.arrayBuffer());
    expect([head.getUint8(13), head.getUint16(14), head.getUint16(16)]).toEqual([1, dpi, dpi]);
  });

  it('exports every page, or just the ones asked for', async () => {
    expect((await run('report.pdf')).outputs.map((o) => o.name)).toEqual([1, 2, 3, 4, 5].map((n) => `report-page-${n}.jpg`));
    expect((await run('report.pdf', { pages: '4-5, 1, 4' })).outputs.map((o) => o.name)).toEqual([4, 5, 1].map((n) => `report-page-${n}.jpg`));
  });

  it('respects page rotation', async () => {
    const { outputs } = await run('letter.pdf', { pages: '2' });
    const image = await load(outputs[0]!.blob);
    expect([image.width, image.height]).toEqual([792, 612]);
  });

  it('makes smaller files at lower quality', async () => {
    const [low, high] = await Promise.all([run('report.pdf', { quality: 20 }), run('report.pdf', { quality: 95 })]);
    expect(low.outputs[0]!.blob.size).toBeLessThan(high.outputs[0]!.blob.size);
  });

  it('draws form values', async () => {
    const { outputs } = await run('form.pdf');
    const image = await load(outputs[0]!.blob);
    const ctx = createCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    // The field sits at x 40-260, y 70-100 from the top. Look inside its border for dark text.
    const { data } = ctx.getImageData(44, 74, 150, 22);
    expect(data.filter((v, i) => i % 4 === 0 && v < 100).length).toBeGreaterThan(50);
  });

  it.each([
    ['locked.pdf', 'locked'],
    ['corrupt.pdf', 'corrupt'],
  ])('explains what is wrong with %s', async (name, code) => {
    await expect(run(name)).rejects.toMatchObject({ code });
  });
  it('estimates close to the real size', async () => {
    const payload = { file: fixture('report.pdf'), options: { dpi: 150, quality: 70, pages: '' } as const };
    const real = (await pdfToImages(payload, () => {}, renderEnv)).outputs.reduce((s, o) => s + o.blob.size, 0);
    const guess = await estimatePdfToImages(payload, renderEnv);
    expect(Math.abs(guess / real - 1)).toBeLessThan(0.1);
  });
  it('rejects pages that do not exist', async () => {
    await expect(run('report.pdf', { pages: '9' })).rejects.toMatchObject({ code: 'bad-range' });
  });
});

describe('safeScale', () => {
  it('leaves normal pages alone and shrinks posters', () => {
    expect(safeScale(595, 842, 300 / 72)).toBeCloseTo(300 / 72);
    const s = safeScale(7200, 7200, 300 / 72);
    expect((7200 * s) ** 2).toBeLessThanOrEqual(64_000_001);
  });
});
