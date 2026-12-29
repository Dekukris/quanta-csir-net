import { errors, toAppError } from '../errors';
import { baseName, formatBytes } from '../format';
import { IMAGE } from '../quality';
import type { JobMap, JobResult, OnProgress, ResizeOptions } from '../types';
import { badTarget, scaled, searchLevel, type DecodedImage, type ImageCodec, type ImageMime } from './codec';
import { jpegOrientation, sniffImage } from './imageInfo';
import { resizedTo } from './resizeSize';

const EXTENSION = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;

async function fitTarget(image: DecodedImage, mime: ImageMime, target: number): Promise<Uint8Array> {
  let best: Uint8Array | null = null;
  let smallest: Uint8Array | null = null;
  const attempt = async (scale: number, quality: number) => {
    const [w, h] = scaled(image.width, image.height, scale);
    const bytes = await image.encode(w, h, mime, quality);
    if (bytes.length <= target && bytes.length > (best?.length ?? 0)) best = bytes;
    if (bytes.length < (smallest?.length ?? Infinity)) smallest = bytes;
    return bytes.length;
  };
  // First lower the quality; only when that isn't enough, give up pixels. PNG has no quality to lower.
  const floor = 0.3;
  const fits = mime !== 'image/png' && (await searchLevel(target, (level) => attempt(1, floor + level * (0.95 - floor)))) !== null;
  if (!fits) await searchLevel(target, (level) => attempt(0.02 + level * 0.98, mime === 'image/png' ? 1 : 0.6), 8);
  return (best ?? smallest)!;
}

async function resizeOne(file: File, options: ResizeOptions, codec: ImageCodec, notes: string[]) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) throw errors.empty(file.name);
  const type = sniffImage(bytes);
  if (!type) throw errors.unsupported(file.name, 'a JPG, PNG or WebP image');
  const format = options.format === 'keep' ? type : options.format;
  const mime: ImageMime = `image/${format}`;
  const { mode } = options;
  const same = format === type && (type !== 'jpeg' || jpegOrientation(bytes) === 1);

  const image = await codec.decode(file);
  try {
    let out: Uint8Array;
    if (mode.kind === 'target') {
      if (!(mode.bytes > 0)) throw badTarget();
      out = same && bytes.length <= mode.bytes ? bytes : await fitTarget(image, mime, mode.bytes);
      if (out.length > mode.bytes) notes.push(`“${file.name}” can’t get down to ${formatBytes(mode.bytes)}, so this is as small as it goes.`);
    } else {
      const [width, height] = resizedTo(image.width, image.height, mode);
      const untouched = same && options.quality === 'original' && width === image.width && height === image.height;
      out = untouched ? bytes : await image.encode(width, height, mime, IMAGE[options.quality]);
    }
    return { name: `${baseName(file.name)}-resized.${EXTENSION[format]}`, blob: new Blob([out as Uint8Array<ArrayBuffer>], { type: mime }) };
  } finally {
    image.close();
  }
}

export async function resizeImages({ files, options }: JobMap['resize'], onProgress: OnProgress, codec: ImageCodec): Promise<JobResult> {
  const outputs = [];
  const notes: string[] = [];
  for (const [i, file] of files.entries()) {
    onProgress(i / files.length, `Image ${i + 1} of ${files.length}`);
    try {
      outputs.push(await resizeOne(file, options, codec, notes));
    } catch (error) {
      throw toAppError(error, file.name);
    }
  }
  return { outputs, notes, before: files.reduce((sum, f) => sum + f.size, 0) };
}
