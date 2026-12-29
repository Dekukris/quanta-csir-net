import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { jpegOrientation } from '../../src/lib/processors/imageInfo';
import { imagesToPdf, placeImage } from '../../src/lib/processors/imagesToPdf';
import { pdfToImages } from '../../src/lib/processors/pdfToImages';
import type { ImagesToPdfOptions } from '../../src/lib/types';
import { bytesOf, codec, fixture, quarters, renderEnv, type Color } from './helpers';

const noop = () => {};
const base: ImagesToPdfOptions = { pageSize: 'match', orientation: 'auto', margin: 'none', recompress: null };

const run = async (files: File[], options: Partial<ImagesToPdfOptions> = {}) =>
  (await imagesToPdf({ files, options: { ...base, ...options } }, noop, codec)).outputs[0]!;

async function rendered(pdf: Blob) {
  const { outputs } = await pdfToImages(
    { file: new File([pdf], 'x.pdf'), options: { dpi: 72, quality: 95, pages: '' } }, noop, renderEnv,
  );
  return Promise.all(outputs.map((o) => quarters(o.blob)));
}

/** Insert an EXIF block carrying only an orientation tag. */
function withOrientation(jpeg: Uint8Array, orientation: number, little: boolean): Uint8Array {
  const exif = new DataView(new ArrayBuffer(36));
  exif.setUint16(0, 0xffe1);
  exif.setUint16(2, 34);
  exif.setUint32(4, 0x45786966);
  exif.setUint16(10, little ? 0x4949 : 0x4d4d);
  exif.setUint16(12, 42, little);
  exif.setUint32(14, 8, little);
  exif.setUint16(18, 1, little);
  exif.setUint16(20, 0x0112, little);
  exif.setUint16(22, 3, little);
  exif.setUint32(24, 1, little);
  exif.setUint16(28, orientation, little);
  return new Uint8Array([...jpeg.subarray(0, 2), ...new Uint8Array(exif.buffer), ...jpeg.subarray(2)]);
}

describe('imagesToPdf', () => {
  it('makes one page per image, in order, from JPG, PNG and WebP', async () => {
    const out = await run([fixture('photo.jpg'), fixture('logo.png'), fixture('photo.webp')]);
    const doc = await PDFDocument.load(await out.blob.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
    expect(out.name).toBe('photo-and-more.pdf');
    const upright: Color[] = ['red', 'green', 'blue', 'yellow'];
    expect(await rendered(out.blob)).toEqual([upright, ['red', 'green', 'blue', 'white'], upright]);
  });

  it('keeps the original JPG data byte for byte', async () => {
    const out = await run([fixture('photo.jpg')]);
    const pdf = Buffer.from(await out.blob.arrayBuffer());
    expect(pdf.includes(Buffer.from(bytesOf('photo.jpg')))).toBe(true);
  });

  // Stored corners are red, green / blue, yellow. The EXIF standard says where they must be shown.
  it.each<[number, Color[]]>([
    [1, ['red', 'green', 'blue', 'yellow']],
    [2, ['green', 'red', 'yellow', 'blue']],
    [3, ['yellow', 'blue', 'green', 'red']],
    [4, ['blue', 'yellow', 'red', 'green']],
    [5, ['red', 'blue', 'green', 'yellow']],
    [6, ['blue', 'red', 'yellow', 'green']],
    [7, ['yellow', 'green', 'blue', 'red']],
    [8, ['green', 'yellow', 'red', 'blue']],
  ])('turns a phone photo with EXIF orientation %i upright', async (orientation, expected) => {
    const jpeg = withOrientation(bytesOf('photo.jpg'), orientation, orientation % 2 === 0);
    expect(jpegOrientation(jpeg)).toBe(orientation);
    const out = await run([new File([jpeg as Uint8Array<ArrayBuffer>], 'phone.jpg')]);
    const page = (await PDFDocument.load(await out.blob.arrayBuffer())).getPage(0);
    expect(page.getWidth() > page.getHeight()).toBe(orientation < 5);
    expect(await rendered(out.blob)).toEqual([expected]);
  });

  it('shrinks the file when asked to recompress', async () => {
    const original = await run([fixture('photo.jpg')]);
    const small = await run([fixture('photo.jpg')], { recompress: { dpi: 72, quality: 40 } });
    expect(small.blob.size).toBeLessThan(original.blob.size * 0.6);
    expect(await rendered(small.blob)).toEqual([['red', 'green', 'blue', 'yellow']]);
  });

  it('never makes an image bigger by recompressing it', async () => {
    const original = await run([fixture('photo.jpg')]);
    const again = await run([fixture('photo.jpg')], { recompress: { dpi: 300, quality: 100 } });
    expect(again.blob.size).toBeLessThanOrEqual(original.blob.size + 200);
  });

  it('names the file that failed', async () => {
    await expect(run([fixture('photo.jpg'), fixture('not-a-pdf.pdf', 'fake.jpg')])).rejects.toMatchObject({
      code: 'unsupported', message: expect.stringContaining('fake.jpg'),
    });
    const broken = new File([bytesOf('photo.jpg').slice(0, 40)], 'cut-off.jpg');
    await expect(run([broken])).rejects.toMatchObject({ message: expect.stringContaining('cut-off.jpg') });
  });
});

describe('placeImage', () => {
  it('turns the page to suit the image on auto', () => {
    expect(placeImage(1200, 800, { ...base, pageSize: 'a4' }).page).toEqual([841.89, 595.28]);
    expect(placeImage(800, 1200, { ...base, pageSize: 'a4' }).page).toEqual([595.28, 841.89]);
    expect(placeImage(1200, 800, { ...base, pageSize: 'letter', orientation: 'portrait' }).page).toEqual([612, 792]);
  });
  it('centres the image inside the margins without stretching it', () => {
    const { page, box } = placeImage(1000, 1000, { ...base, pageSize: 'letter', margin: 'large' });
    expect(box.width).toBeCloseTo(box.height);
    expect(box.width).toBeCloseTo(612 - 108);
    expect(box.x + box.width / 2).toBeCloseTo(page[0] / 2);
    expect(box.y + box.height / 2).toBeCloseTo(page[1] / 2);
  });
  it('caps matched pages at A4 length', () => {
    expect(Math.max(...placeImage(8000, 6000, base).page)).toBeCloseTo(841.89);
  });
});
