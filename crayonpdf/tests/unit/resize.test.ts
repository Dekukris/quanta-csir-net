import { loadImage } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { estimators } from '../../src/lib/processors/estimate';
import { sniffImage } from '../../src/lib/processors/imageInfo';
import { resizeImages } from '../../src/lib/processors/resize';
import { resizedTo } from '../../src/lib/processors/resizeSize';
import type { ResizeOptions } from '../../src/lib/types';
import { bytesOf, codec, fixture, quarters } from './helpers';

const base: ResizeOptions = { mode: { kind: 'percent', percent: 100 }, format: 'keep', quality: 'high' };
const run = (names: string[], options: Partial<ResizeOptions>) =>
  resizeImages({ files: names.map((n) => fixture(n)), options: { ...base, ...options } }, () => {}, codec);
const inspect = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const { width, height } = await loadImage(Buffer.from(bytes));
  return { type: sniffImage(bytes), width, height };
};

describe('resizeImages', () => {
  it('resizes by percent, keeping each format', async () => {
    const { outputs } = await run(['photo.jpg', 'logo.png', 'photo.webp'], { mode: { kind: 'percent', percent: 50 } });
    expect(await Promise.all(outputs.map((o) => inspect(o.blob)))).toEqual([
      { type: 'jpeg', width: 450, height: 300 }, { type: 'png', width: 200, height: 200 }, { type: 'webp', width: 300, height: 150 },
    ]);
    expect(outputs.map((o) => o.name)).toEqual(['photo-resized.jpg', 'logo-resized.png', 'photo-resized.webp']);
  });
  it('converts formats and fills transparency with white for JPG', async () => {
    const { outputs } = await run(['logo.png'], { format: 'jpeg' });
    expect((await inspect(outputs[0]!.blob)).type).toBe('jpeg');
    expect(await quarters(outputs[0]!.blob)).toEqual(['red', 'green', 'blue', 'white']);
  });
  it.each([
    ['photo.jpg', 'keep', 60], ['photo.jpg', 'keep', 8], ['photo.jpg', 'png', 100], ['photo.jpg', 'webp', 40],
  ] as const)('gets %s as %s under %i KB', async (name, format, kb) => {
    const { outputs, notes } = await run([name], { format, mode: { kind: 'target', bytes: kb * 1024 } });
    expect(outputs[0]!.blob.size).toBeLessThanOrEqual(kb * 1024);
    expect(outputs[0]!.blob.size).toBeGreaterThan(kb * 1024 * 0.6);
    expect(notes).toEqual([]);
    expect(await quarters(outputs[0]!.blob)).toEqual(['red', 'green', 'blue', 'yellow']);
  });
  it('hands back the original untouched when nothing needs to change', async () => {
    const { outputs } = await run(['photo.jpg'], { quality: 'original' });
    expect(new Uint8Array(await outputs[0]!.blob.arrayBuffer())).toEqual(bytesOf('photo.jpg'));
  });
  it('estimates the size', async () => {
    const payload = { files: [fixture('photo.jpg')], options: { ...base, quality: 'low' } as ResizeOptions };
    expect(await estimators.resize(payload, codec)).toBe((await resizeImages(payload, () => {}, codec)).outputs[0]!.blob.size);
  });
  it('names a bad file', async () => {
    await expect(run(['photo.jpg', 'corrupt.pdf'], {})).rejects.toMatchObject({ message: expect.stringContaining('corrupt.pdf') });
  });
});

describe('resizedTo', () => {
  it('fits inside the box unless stretched', () => {
    const box = { kind: 'dimensions', width: 100, height: 100 } as const;
    expect(resizedTo(900, 600, { ...box, stretch: false })).toEqual([100, 67]);
    expect(resizedTo(900, 600, { ...box, stretch: true })).toEqual([100, 100]);
    expect(resizedTo(900, 600, { ...box, width: null, stretch: false })).toEqual([150, 100]);
  });
  it('refuses empty or zero sizes', () => {
    expect(() => resizedTo(9, 9, { kind: 'dimensions', width: null, height: null, stretch: false })).toThrow(/width/);
    expect(() => resizedTo(9, 9, { kind: 'percent', percent: 0 })).toThrow(/percentage/);
  });
});
