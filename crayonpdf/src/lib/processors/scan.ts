import { errors, toAppError } from '../errors';
import { baseName, padIndex } from '../format';
import { SCAN } from '../quality';
import type { JobMap, JobResult, OnProgress, Quad, ScanFilter } from '../types';
import type { DecodedImage, ImageCodec } from './codec';
import { sniffImage } from './imageInfo';
import { applyFilter, detectPage, flatSize, flatten, type Detection } from './scanGeometry';

/** Long side of an A4 page, in inches. */
const PAGE_INCHES = 11.69;

async function open(file: File, codec: ImageCodec): Promise<DecodedImage> {
  if (file.size === 0) throw errors.empty(file.name);
  if (!sniffImage(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) throw errors.unsupported(file.name, 'a JPG, PNG or WebP image');
  try {
    return await codec.decode(file);
  } catch (error) {
    const known = toAppError(error, file.name);
    throw known.code === 'unknown' ? errors.corrupt(file.name) : known;
  }
}

const fit = (image: DecodedImage, longest: number) => {
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  return image.pixels(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
};

export async function detectScan(file: File, codec: ImageCodec): Promise<Detection> {
  const image = await open(file, codec);
  try {
    return detectPage(fit(image, 480));
  } finally {
    image.close();
  }
}

export async function renderScan(file: File, quad: Quad, filter: ScanFilter, longest: number, quality: number, codec: ImageCodec): Promise<Uint8Array> {
  const image = await open(file, codec);
  try {
    const [width, height] = flatSize(quad, image.width, image.height, longest);
    // Shrink first when the photo has far more detail than needed: faster, and avoids speckle.
    const [fullW, fullH] = flatSize(quad, image.width, image.height, Infinity);
    const shrink = Math.min(1, Math.max(width, height) / Math.max(fullW, fullH));
    const source = fit(image, Math.max(image.width, image.height) * shrink);
    const page = await codec.fromPixels(applyFilter(flatten(source, quad, width, height), filter));
    try {
      return await page.encode(width, height, 'image/jpeg', quality);
    } finally {
      page.close();
    }
  } finally {
    image.close();
  }
}

export async function scanPages({ pages, options }: JobMap['scan'], onProgress: OnProgress, codec: ImageCodec): Promise<JobResult> {
  const { dpi, quality } = SCAN[options.quality];
  const stem = pages.length === 1 ? `${baseName(pages[0]!.file.name)}-scan` : 'scan';
  const images: File[] = [];
  for (const [i, { file, quad, filter = 'original' }] of pages.entries()) {
    onProgress(i / (pages.length + 1), `Page ${i + 1} of ${pages.length}`);
    const jpeg = await renderScan(file, quad, filter, dpi * PAGE_INCHES, quality, codec);
    const name = pages.length === 1 ? `${stem}.jpg` : `${stem}-page-${padIndex(i + 1, pages.length)}.jpg`;
    images.push(new File([jpeg as Uint8Array<ArrayBuffer>], name, { type: 'image/jpeg' }));
  }
  if (options.output === 'jpg') return { outputs: images.map((f) => ({ name: f.name, blob: f })), notes: [] };
  const { imagesToPdf } = await import('./imagesToPdf');
  const { outputs } = await imagesToPdf(
    { files: images, options: { pageSize: 'match', orientation: 'auto', margin: 'none', recompress: null } }, () => {}, codec,
  );
  return { outputs: [{ name: `${stem}.pdf`, blob: outputs[0]!.blob }], notes: [] };
}
