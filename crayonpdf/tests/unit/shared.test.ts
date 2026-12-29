import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { toAppError } from '../../src/lib/errors';
import { baseName, formatBytes } from '../../src/lib/format';
import { sniffImage } from '../../src/lib/processors/imageInfo';
import { zipFiles } from '../../src/lib/processors/zip';
import { bytesOf } from './helpers';

describe('zipFiles', () => {
  it('packs every file with its contents intact', async () => {
    const files = ['report.pdf', 'photo.jpg'].map((name) => ({ name, blob: new Blob([bytesOf(name)]) }));
    const { outputs } = await zipFiles({ files, name: 'all.zip' }, () => {});
    const zip = await JSZip.loadAsync(await outputs[0]!.blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(['report.pdf', 'photo.jpg']);
    expect(await zip.file('photo.jpg')!.async('uint8array')).toEqual(bytesOf('photo.jpg'));
  });
});

describe('toAppError', () => {
  it.each([
    [Object.assign(new Error('No password given'), { name: 'PasswordException' }), 'locked'],
    [new RangeError('Array buffer allocation failed'), 'out-of-memory'],
    [new Error('Failed to parse PDF document'), 'corrupt'],
    ['weird', 'unknown'],
  ])('sorts %s', (error, code) => {
    const e = toAppError(error, 'a.pdf');
    expect(e.code).toBe(code);
    expect(e.hint.length).toBeGreaterThan(10);
  });
});

describe('small helpers', () => {
  it('formats sizes', () => expect([0, 900, 1536, 25 * 1024 ** 2].map(formatBytes)).toEqual(['0 B', '900 B', '1.5 KB', '25 MB']));
  it('cleans file names', () => expect(['a.b.pdf', 'x/y:z.pdf', '.pdf'].map(baseName)).toEqual(['a.b', 'x-y-z', 'file']));
  it('identifies images by content', () =>
    expect(['photo.jpg', 'logo.png', 'photo.webp', 'report.pdf'].map((f) => sniffImage(bytesOf(f)))).toEqual(['jpeg', 'png', 'webp', null]));
});
