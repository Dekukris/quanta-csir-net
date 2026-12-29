import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from 'pdf-lib';
import type { ImageSettings } from '../quality';
import { scaled, type DecodedImage, type ImageCodec, type Pixels } from './codec';
import { stripExif } from './imageInfo';

const n = (name: string) => PDFName.of(name);
/** Smaller pictures (icons, rules) aren't worth touching. */
const MIN_BYTES = 4096;

export interface PdfImage {
  ref: PDFRef;
  stream: PDFRawStream;
  width: number;
  height: number;
  size: number;
}
export interface SmallerImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

const numberAt = (dict: PDFDict, key: string) => {
  const value = dict.lookup(n(key));
  return value instanceof PDFNumber ? value.asNumber() : 0;
};

/** Colour channels of an image we know how to re-encode: 1 (grey) or 3 (RGB). Anything else is left alone. */
function channels(dict: PDFDict): 1 | 3 | null {
  const space = dict.lookup(n('ColorSpace'));
  if (space === n('DeviceGray')) return 1;
  if (space === n('DeviceRGB')) return 3;
  if (!(space instanceof PDFArray)) return null;
  const family = space.lookup(0);
  if (family === n('CalGray')) return 1;
  if (family === n('CalRGB')) return 3;
  if (family !== n('ICCBased')) return null;
  const profile = space.lookup(1);
  const count = profile instanceof PDFRawStream ? numberAt(profile.dict, 'N') : 0;
  return count === 1 || count === 3 ? count : null;
}

function filterOf(dict: PDFDict): string | null {
  let filter = dict.lookup(n('Filter'));
  if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : undefined;
  return filter instanceof PDFName ? filter.asString().slice(1) : null;
}

/** Pictures in the document that can safely be stored as smaller JPEGs. */
export function findImages(doc: PDFDocument): PdfImage[] {
  const objects = doc.context.enumerateIndirectObjects();
  const masks = new Set<PDFObject>();
  for (const [, object] of objects) {
    if (!(object instanceof PDFRawStream)) continue;
    for (const key of ['SMask', 'Mask']) {
      const mask = object.dict.get(n(key));
      if (mask instanceof PDFRef) masks.add(mask);
    }
  }
  const found: PdfImage[] = [];
  for (const [ref, stream] of objects) {
    if (!(stream instanceof PDFRawStream) || masks.has(ref)) continue;
    const { dict, contents } = stream;
    if (dict.lookup(n('Subtype')) !== n('Image') || contents.length < MIN_BYTES) continue;
    // Colour-key masks and inverted colours depend on exact pixel values, which JPEG changes.
    if (dict.has(n('Decode')) || dict.lookup(n('Mask')) instanceof PDFArray) continue;
    const mask = dict.lookup(n('SMask'));
    if (mask instanceof PDFRawStream && mask.dict.has(n('Matte'))) continue;
    const filter = filterOf(dict);
    if ((filter !== 'DCTDecode' && filter !== 'FlateDecode') || !channels(dict)) continue;
    if (numberAt(dict, 'BitsPerComponent') !== 8) continue;
    const [width, height] = [numberAt(dict, 'Width'), numberAt(dict, 'Height')];
    if (width > 0 && height > 0) found.push({ ref, stream, width, height, size: contents.length });
  }
  return found;
}

/** Undo the PNG row filters that PDF writers use to make Flate images smaller. */
export function undoPredictor(data: Uint8Array, columns: number, colors: number): Uint8Array {
  const rowBytes = columns * colors;
  const rows = Math.floor(data.length / (rowBytes + 1));
  const out = new Uint8Array(rows * rowBytes);
  for (let y = 0; y < rows; y++) {
    const type = data[y * (rowBytes + 1)]!;
    const from = y * (rowBytes + 1) + 1;
    const to = y * rowBytes;
    for (let x = 0; x < rowBytes; x++) {
      const left = x >= colors ? out[to + x - colors]! : 0;
      const up = y > 0 ? out[to + x - rowBytes]! : 0;
      const corner = y > 0 && x >= colors ? out[to + x - rowBytes - colors]! : 0;
      let guess = 0;
      if (type === 1) guess = left;
      else if (type === 2) guess = up;
      else if (type === 3) guess = (left + up) >> 1;
      else if (type === 4) {
        const p = left + up - corner;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      out[to + x] = data[from + x]! + guess;
    }
  }
  return out;
}

function rawPixels({ stream, width, height }: PdfImage): Pixels | null {
  const colors = channels(stream.dict)!;
  let parms = stream.dict.lookup(n('DecodeParms'));
  if (parms instanceof PDFArray) parms = parms.lookup(0);
  let bytes = decodePDFRawStream(stream).decode();
  if (parms instanceof PDFDict) {
    const predictor = numberAt(parms, 'Predictor');
    if (predictor === 2) return null; // TIFF prediction: rare
    if (predictor >= 10) bytes = undoPredictor(bytes, width, colors);
  }
  if (bytes.length < width * height * colors) return null;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, o = 0; o < data.length; i += colors, o += 4) {
    data[o] = bytes[i]!;
    data[o + 1] = bytes[colors === 3 ? i + 1 : i]!;
    data[o + 2] = bytes[colors === 3 ? i + 2 : i]!;
    data[o + 3] = 255;
  }
  return { data, width, height };
}

/** Longest page side in inches. A picture never needs more pixels than would fill it. */
export function longestSide(doc: PDFDocument): number {
  return Math.max(1, ...doc.getPages().map((p) => Math.max(p.getWidth(), p.getHeight()))) / 72;
}

/** A smaller version of one picture, or null if there's nothing to gain or it can't be read. */
export async function shrinkImage(image: PdfImage, settings: ImageSettings, inches: number, codec: ImageCodec): Promise<SmallerImage | null> {
  let decoded: DecodedImage | null = null;
  try {
    if (filterOf(image.stream.dict) === 'DCTDecode') {
      // PDF ignores a JPEG's EXIF rotation, so it must not be applied here either.
      decoded = await codec.decode(new Blob([stripExif(image.stream.contents) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }));
    } else {
      const pixels = rawPixels(image);
      if (!pixels) return null;
      decoded = await codec.fromPixels(pixels);
    }
    const scale = Math.min(1, (inches * settings.dpi) / Math.max(decoded.width, decoded.height));
    const [width, height] = scaled(decoded.width, decoded.height, scale);
    const bytes = await decoded.encode(width, height, 'image/jpeg', settings.quality);
    return bytes.length < image.size * 0.97 ? { bytes, width, height } : null;
  } catch {
    return null; // an odd picture stays as it is; the rest of the file still benefits
  } finally {
    decoded?.close();
  }
}

export function replaceImage(context: PDFContext, { ref, stream }: PdfImage, smaller: SmallerImage) {
  const dict = stream.dict.clone(context);
  dict.delete(n('DecodeParms'));
  dict.set(n('Filter'), n('DCTDecode'));
  dict.set(n('Width'), PDFNumber.of(smaller.width));
  dict.set(n('Height'), PDFNumber.of(smaller.height));
  // Canvas always writes three channels, even for grey pictures.
  if (channels(stream.dict) === 1) dict.set(n('ColorSpace'), n('DeviceRGB'));
  context.assign(ref, PDFRawStream.of(dict, smaller.bytes));
}

/** Reduce every picture in the document. Text and line art are never touched. */
export async function reduceImages(doc: PDFDocument, settings: ImageSettings, codec: ImageCodec, onImage: (done: number, total: number) => void) {
  const images = findImages(doc);
  const inches = longestSide(doc);
  for (const [i, image] of images.entries()) {
    onImage(i, images.length);
    const smaller = await shrinkImage(image, settings, inches, codec);
    if (smaller) replaceImage(doc.context, image, smaller);
  }
}

/** Drop objects nothing points to, and compress streams that were stored raw. */
export function tidy(doc: PDFDocument) {
  const { context } = doc;
  const { Root, Info, ID } = context.trailerInfo;
  const reached = new Set<PDFRef>();
  const queue: (PDFObject | undefined)[] = [Root, Info, ID];
  while (queue.length) {
    const object = queue.pop();
    if (object instanceof PDFRef) {
      if (reached.has(object)) continue;
      reached.add(object);
      queue.push(context.lookup(object));
    } else if (object instanceof PDFArray) queue.push(...object.asArray());
    else if (object instanceof PDFDict) queue.push(...object.values());
    else if (object instanceof PDFRawStream) queue.push(...object.dict.values());
  }
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!reached.has(ref)) context.delete(ref);
    else if (object instanceof PDFRawStream && !object.dict.has(n('Filter')) && object.contents.length > 256) {
      // XMP metadata is meant to stay readable to tools that don't parse PDF.
      if (object.dict.lookup(n('Type')) === n('Metadata')) continue;
      const packed = context.flateStream(object.contents);
      const dict = object.dict.clone(context);
      dict.set(n('Filter'), n('FlateDecode'));
      dict.delete(n('DecodeParms'));
      context.assign(ref, PDFRawStream.of(dict, packed.contents));
    }
  }
}
