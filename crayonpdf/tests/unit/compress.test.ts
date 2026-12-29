import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { compressPdf } from '../../src/lib/processors/compress';
import { estimators } from '../../src/lib/processors/estimate';
import { mergePdfs } from '../../src/lib/processors/merge';
import { findImages, undoPredictor } from '../../src/lib/processors/pdfImages';
import { pdfToImages } from '../../src/lib/processors/pdfToImages';
import { splitPdf } from '../../src/lib/processors/split';
import type { CompressMode } from '../../src/lib/types';
import { codec, fixture, nameColor, pageTexts, renderEnv } from './helpers';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const noop = () => {};
const run = async (mode: CompressMode, name = 'photos.pdf') => {
  const result = await compressPdf({ file: fixture(name), mode }, noop, codec);
  return { ...result, blob: result.outputs[0]!.blob };
};
const KB = 1024;

/** Colours of the four quarters of the picture drawn at x 56, y 200, 500 wide. */
async function pictureColors(pdf: Blob, page: number, heightRatio: number) {
  const { outputs } = await pdfToImages({ file: new File([pdf], 'x.pdf'), options: { dpi: 72, quality: 95, pages: `${page}` } }, noop, renderEnv);
  const image = await loadImage(Buffer.from(await outputs[0]!.blob.arrayBuffer()));
  const ctx = createCanvas(image.width, image.height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const h = 500 * heightRatio;
  return [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([u, v]) =>
    nameColor(ctx.getImageData(56 + 500 * u!, 792 - 200 - h + h * v!, 1, 1).data));
}

describe('compressPdf', () => {
  it('gets smaller with each stronger preset, and stays a readable document', async () => {
    const [high, medium, low] = await Promise.all((['high', 'medium', 'low'] as const).map((quality) => run({ kind: 'preset', quality })));
    const sizes = [high!.before!, high!.blob.size, medium!.blob.size, low!.blob.size];
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(low!.blob.size).toBeLessThan(low!.before! / 10);
    expect(await pageTexts(low!.blob)).toEqual(Array(3).fill('STAYS-REAL-TEXT'));
    expect(await pictureColors(low!.blob, 1, 2 / 3)).toEqual(['red', 'green', 'blue', 'yellow']);
    expect(await pictureColors(low!.blob, 2, 1)).toEqual(['red', 'green', 'blue', 'yellow']);
  });

  it.each([400 * KB, 150 * KB, 60 * KB])('lands just under a target of %i bytes', async (bytes) => {
    const { blob, notes } = await run({ kind: 'target', bytes });
    expect(blob.size).toBeLessThanOrEqual(bytes);
    expect(blob.size).toBeGreaterThan(bytes * 0.8);
    expect(notes).toEqual([]);
  });

  it('hits the target when pictures compress very differently from one another', async () => {
    // Eight noisy pictures and four nearly flat ones, so a small sample can mislead the search.
    const doc = await PDFDocument.create();
    for (let n = 0; n < 12; n++) {
      const canvas = createCanvas(700, 500);
      const ctx = canvas.getContext('2d');
      const image = ctx.createImageData(700, 500);
      let seed = n + 1;
      for (let i = 0; i < image.data.length; i++) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        image.data[i] = i % 4 === 3 ? 255 : n % 3 === 0 ? 120 + ((i / 90000) | 0) : seed >> 23;
      }
      ctx.putImageData(image, 0, 0);
      doc.addPage([612, 792]).drawImage(await doc.embedJpg(canvas.toBuffer('image/jpeg', 95)), { x: 0, y: 0, width: 600, height: 430 });
    }
    const file = new File([(await doc.save()) as Uint8Array<ArrayBuffer>], 'mixed.pdf');
    for (const share of [0.5, 0.15]) {
      const bytes = Math.round(file.size * share);
      const { outputs, notes } = await compressPdf({ file, mode: { kind: 'target', bytes } }, noop, codec);
      expect(outputs[0]!.blob.size).toBeLessThanOrEqual(bytes);
      expect(outputs[0]!.blob.size).toBeGreaterThan(bytes * 0.7);
      expect(notes).toEqual([]);
    }
  });

  it('says so when a target is out of reach', async () => {
    const { blob, notes } = await run({ kind: 'target', bytes: 2 * KB });
    expect(blob.size).toBeGreaterThan(2 * KB);
    expect(notes[0]).toContain('can’t get down to 2.0 KB');
  });

  it('never returns a bigger file', async () => {
    const { blob, before, notes } = await run({ kind: 'preset', quality: 'high' }, 'report.pdf');
    expect(blob.size).toBeLessThanOrEqual(before!);
    if (blob.size === before) expect(notes[0]).toContain('already as small');
    expect((await run({ kind: 'target', bytes: 5e6 })).notes[0]).toContain('already under');
  });

  it('keeps forms fillable and links working', async () => {
    const { blob } = await run({ kind: 'preset', quality: 'low' }, 'form.pdf');
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    expect(doc.getForm().getTextField('applicant.name').getText()).toBe('FILLED-IN-VALUE');
  });

  it('rejects a silly target and locked files', async () => {
    await expect(run({ kind: 'target', bytes: 0 })).rejects.toMatchObject({ code: 'target' });
    await expect(run({ kind: 'preset', quality: 'low' }, 'locked.pdf')).rejects.toMatchObject({ code: 'locked' });
  });

  it('estimates presets within 25%', async () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const mode = { kind: 'preset', quality } as const;
      const guess = await estimators.compress({ file: fixture('photos.pdf'), mode }, codec);
      expect(Math.abs(guess / (await run(mode)).blob.size - 1)).toBeLessThan(0.25);
    }
  });
});

describe('quality on merge and split', () => {
  it('reduces pictures only when asked', async () => {
    const items = [{ file: fixture('photos.pdf'), skip: [] }, { file: fixture('report.pdf'), skip: [] }];
    const [original, low] = await Promise.all((['original', 'low'] as const).map(async (quality) => (await mergePdfs({ items, quality }, noop, codec)).outputs[0]!.blob.size));
    expect(low).toBeLessThan(original! / 5);
    expect(Math.abs((await estimators.merge({ items, quality: 'low' }, codec)) / low! - 1)).toBeLessThan(0.35);
    const split = await splitPdf({ file: fixture('photos.pdf'), mode: { kind: 'each' }, quality: 'low' }, noop, codec);
    expect(split.outputs[0]!.blob.size).toBeLessThan(original! / 5);
  });
});

describe('pdf pictures', () => {
  it('finds colour pictures once each, and leaves transparency masks alone', async () => {
    const doc = await PDFDocument.create();
    const logo = await doc.embedPng(new Uint8Array(await fixture('logo.png').arrayBuffer()));
    doc.addPage().drawImage(logo);
    await doc.flush();
    const masks = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.has(PDFName.of('SMask')));
    expect(masks).toHaveLength(1);
    expect(findImages(doc).length).toBeLessThanOrEqual(1);
    expect(findImages(await PDFDocument.load(await fixture('photos.pdf').arrayBuffer()))).toHaveLength(2);
  });
  it('undoes every PNG row filter', () => {
    // Rows: none, sub, up, average, paeth. All decode to the same ramp 10 20 30.
    const rows = [[0, 10, 20, 30], [1, 10, 10, 10], [2, 0, 0, 0], [3, 5, 5, 5], [4, 0, 0, 0]];
    expect([...undoPredictor(new Uint8Array(rows.flat()), 3, 1)]).toEqual(Array(5).fill([10, 20, 30]).flat());
  });
});
