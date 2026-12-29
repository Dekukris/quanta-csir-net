export type ImageType = 'jpeg' | 'png' | 'webp';

/** Identify an image from its first bytes. File extensions lie; phones love naming HEIC files ".jpg". */
export function sniffImage(b: Uint8Array): ImageType | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  const ascii = String.fromCharCode(...b.subarray(0, 12));
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'webp';
  return null;
}

/** EXIF orientation (1-8) of a JPEG; 1 when there is none. */
export function jpegOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 4 <= view.byteLength) {
    if (view.getUint8(at) !== 0xff) return 1;
    const marker = view.getUint8(at + 1);
    if (marker === 0xda || marker === 0xd9) return 1; // image data starts: no EXIF seen
    const length = view.getUint16(at + 2);
    const isExif = marker === 0xe1 && at + 18 <= view.byteLength && view.getUint32(at + 4) === 0x45786966;
    if (isExif) return readTiffOrientation(view, at + 10, Math.min(at + 2 + length, view.byteLength));
    at += 2 + length;
  }
  return 1;
}

function readTiffOrientation(view: DataView, tiff: number, end: number): number {
  const little = view.getUint16(tiff) === 0x4949;
  const ifd = tiff + view.getUint32(tiff + 4, little);
  if (ifd + 2 > end) return 1;
  const count = view.getUint16(ifd, little);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > end) return 1;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

/** Canvas encoders leave the JPEG's DPI unset; fill it in so the image prints at its true size. */
export function setJpegDpi(jpeg: Uint8Array, dpi: number): Uint8Array {
  const isJfif = jpeg[2] === 0xff && jpeg[3] === 0xe0 && String.fromCharCode(...jpeg.subarray(6, 10)) === 'JFIF';
  if (isJfif) jpeg.set([1, dpi >> 8, dpi & 0xff, dpi >> 8, dpi & 0xff], 13);
  return jpeg;
}

/** Remove EXIF blocks from a JPEG, leaving the picture data untouched. */
export function stripExif(jpeg: Uint8Array): Uint8Array {
  const keep: Uint8Array[] = [jpeg.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff && jpeg[at + 1] !== 0xda) {
    const end = at + 2 + (jpeg[at + 2]! << 8) + jpeg[at + 3]!;
    if (jpeg[at + 1] !== 0xe1) keep.push(jpeg.subarray(at, end));
    at = end;
  }
  if (at === 2 || keep.length === 0) return jpeg;
  keep.push(jpeg.subarray(at));
  const out = new Uint8Array(keep.reduce((sum, part) => sum + part.length, 0));
  let to = 0;
  for (const part of keep) {
    out.set(part, to);
    to += part.length;
  }
  return out;
}
