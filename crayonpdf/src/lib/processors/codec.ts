import { AppError } from '../errors';

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export interface Pixels {
  /** RGBA, 8 bits each. */
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface DecodedImage {
  width: number;
  height: number;
  /** Encode at the given pixel size. JPEG gets a white background, because it has no transparency. */
  encode(width: number, height: number, mime: ImageMime, quality: number): Promise<Uint8Array>;
  pixels(width: number, height: number): Pixels;
  close(): void;
}

/** Decoding needs a canvas, which differs between the browser and the test runner. */
export interface ImageCodec {
  /** Must apply EXIF orientation, so the result is already upright. */
  decode(file: Blob): Promise<DecodedImage>;
  fromPixels(pixels: Pixels): Promise<DecodedImage>;
}

// Beyond this, browsers hand back a blank canvas instead of an error.
const MAX_SIDE = 16_000;
const MAX_PIXELS = 64_000_000;

/** Largest scale up to `wanted` that still fits in a canvas. */
export function safeScale(width: number, height: number, wanted: number, maxPixels = MAX_PIXELS): number {
  return Math.min(wanted, MAX_SIDE / Math.max(width, height), Math.sqrt(maxPixels / (width * height)));
}

export const scaled = (width: number, height: number, scale: number): [number, number] => [
  Math.max(1, Math.round(width * scale)),
  Math.max(1, Math.round(height * scale)),
];

/**
 * Find the highest level (0-1) whose size fits the target. `sizeAt` must grow with the level.
 * Returns null when even level 0 is too big.
 */
export async function searchLevel(target: number, sizeAt: (level: number) => Promise<number>, steps = 7): Promise<number | null> {
  if ((await sizeAt(1)) <= target) return 1;
  if ((await sizeAt(0)) > target) return null;
  let low = 0;
  let high = 1;
  for (let i = 0; i < steps; i++) {
    const middle = (low + high) / 2;
    if ((await sizeAt(middle)) <= target) low = middle;
    else high = middle;
  }
  return low;
}

export const badTarget = () =>
  new AppError('target', 'Enter the size you want.', 'Use a number above zero, such as 500 KB or 2 MB.');
