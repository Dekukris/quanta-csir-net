import {
  concatTransformationMatrix,
  drawObject,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  type PDFImage,
} from 'pdf-lib';
import { errors, toAppError } from '../errors';
import { baseName } from '../format';
import type { ImagesToPdfOptions, JobMap, JobResult, OnProgress } from '../types';
import { jpegOrientation, sniffImage } from './imageInfo';
import { savePdf } from './pdfDoc';

export interface DecodedImage {
  width: number;
  height: number;
  /** Encode as JPEG on a white background, at the given pixel size. */
  toJpeg(width: number, height: number, quality: number): Promise<Uint8Array>;
  close(): void;
}

/** Decoding needs a canvas, which differs between the browser and the test runner. */
export interface ImageCodec {
  /** Must apply EXIF orientation, so the result is already upright. */
  decode(file: Blob): Promise<DecodedImage>;
}

const A4 = [595.28, 841.89] as const;
const LETTER = [612, 792] as const;
const MARGINS = { none: 0, small: 18, large: 54 };
const SCREEN_DPI = 96;

interface Placement {
  page: [number, number];
  box: { x: number; y: number; width: number; height: number };
}

export function placeImage(width: number, height: number, o: ImagesToPdfOptions): Placement {
  const margin = MARGINS[o.margin];
  if (o.pageSize === 'match') {
    // Natural size, but never longer than A4: a 48-megapixel photo shouldn't make a poster.
    const scale = Math.min(72 / SCREEN_DPI, A4[1] / Math.max(width, height));
    const w = width * scale;
    const h = height * scale;
    return { page: [w + margin * 2, h + margin * 2], box: { x: margin, y: margin, width: w, height: h } };
  }
  const [short, long] = o.pageSize === 'a4' ? A4 : LETTER;
  const landscape = o.orientation === 'landscape' || (o.orientation === 'auto' && width > height);
  const page: [number, number] = landscape ? [long, short] : [short, long];
  const scale = Math.min((page[0] - margin * 2) / width, (page[1] - margin * 2) / height);
  const w = width * scale;
  const h = height * scale;
  return { page, box: { x: (page[0] - w) / 2, y: (page[1] - h) / 2, width: w, height: h } };
}

/** Maps the image's unit square onto the box, turning it upright for each EXIF orientation. */
export function orientationMatrix(
  orientation: number,
  { x, y, width: w, height: h }: Placement['box'],
): [number, number, number, number, number, number] {
  switch (orientation) {
    case 2: return [-w, 0, 0, h, x + w, y];
    case 3: return [-w, 0, 0, -h, x + w, y + h];
    case 4: return [w, 0, 0, -h, x, y + h];
    case 5: return [0, -h, -w, 0, x + w, y + h];
    case 6: return [0, -h, w, 0, x, y + h];
    case 7: return [0, h, w, 0, x, y];
    case 8: return [0, h, -w, 0, x + w, y];
    default: return [w, 0, 0, h, x, y];
  }
}

async function addImagePage(doc: PDFDocument, file: File, options: ImagesToPdfOptions, codec: ImageCodec) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length === 0) throw errors.empty(file.name);
  const type = sniffImage(bytes);
  if (!type) throw errors.unsupported(file.name, 'a JPG, PNG or WebP image');

  let image: PDFImage | undefined;
  let orientation = 1;
  const embedOriginal = async () => {
    if (type === 'jpeg') orientation = jpegOrientation(bytes);
    return type === 'jpeg' ? doc.embedJpg(bytes) : doc.embedPng(bytes);
  };

  if (!options.recompress && type !== 'webp') {
    image = await embedOriginal();
  } else {
    // PDF has no WebP support, so "keep original" still means one near-lossless conversion for those.
    const quality = options.recompress ? options.recompress.quality / 100 : 0.95;
    const decoded = await codec.decode(file);
    try {
      const { box } = placeImage(decoded.width, decoded.height, options);
      const maxWidth = options.recompress ? (box.width / 72) * options.recompress.dpi : Infinity;
      const scale = Math.min(1, maxWidth / decoded.width);
      const jpeg = await decoded.toJpeg(
        Math.max(1, Math.round(decoded.width * scale)),
        Math.max(1, Math.round(decoded.height * scale)),
        quality,
      );
      // Re-encoding a well-compressed image can make it bigger; then the original wins.
      image = type !== 'webp' && jpeg.length >= bytes.length ? await embedOriginal() : await doc.embedJpg(jpeg);
    } finally {
      decoded.close();
    }
  }

  const sideways = orientation >= 5;
  const [width, height] = sideways ? [image.height, image.width] : [image.width, image.height];
  const { page: size, box } = placeImage(width, height, options);
  const page = doc.addPage(size);
  const key = page.node.newXObject('Image', image.ref);
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(...orientationMatrix(orientation, box)),
    drawObject(key),
    popGraphicsState(),
  );
  // Write this image out now, so a long batch doesn't hold every decoded picture until the end.
  await image.embed();
}

export async function imagesToPdf(
  { files, options }: JobMap['imagesToPdf'],
  onProgress: OnProgress,
  codec: ImageCodec,
): Promise<JobResult> {
  const doc = await PDFDocument.create();
  for (const [i, file] of files.entries()) {
    onProgress(i / (files.length + 1), `Adding image ${i + 1} of ${files.length}`);
    try {
      await addImagePage(doc, file, options, codec);
    } catch (error) {
      throw toAppError(error, file.name);
    }
  }
  onProgress(files.length / (files.length + 1), 'Saving');
  const name = files.length === 1 ? `${baseName(files[0]!.name)}.pdf` : `${baseName(files[0]!.name)}-and-more.pdf`;
  return { outputs: [{ name, blob: await savePdf(doc) }], notes: [] };
}
