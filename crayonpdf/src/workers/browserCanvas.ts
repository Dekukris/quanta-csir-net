import { AppError } from '../lib/errors';
import { BASELINE, cssFont, LINE_HEIGHT, TEXT_MARGIN, type DrawText } from '../lib/edit';
import { safeScale, scaled, type DecodedImage, type ImageCodec } from '../lib/processors/codec';

/** Draws text with the device's own fonts, for alphabets that PDF's built-in font lacks. */
export const drawText: DrawText = async ({ lines, size, color, bold, font, w, h }) => {
  const margin = size * TEXT_MARGIN;
  const scale = safeScale(w + 2 * margin, h + 2 * margin, 300 / 72);
  const canvas = new OffscreenCanvas(...scaled(w + 2 * margin, h + 2 * margin, scale));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  const { style, family } = cssFont({ bold, font });
  ctx.font = `${style}${size}px ${family}`;
  ctx.fillStyle = color;
  lines.forEach((line, i) => ctx.fillText(line, margin, margin + size * (BASELINE + i * LINE_HEIGHT)));
  return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
};

export async function canvasToJpeg(canvas: OffscreenCanvas, quality: number): Promise<Uint8Array> {
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  return new Uint8Array(await blob.arrayBuffer());
}

function wrap(source: ImageBitmap | OffscreenCanvas): DecodedImage {
  const draw = (width: number, height: number, white: boolean) => {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d')!;
    if (white) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
    return { canvas, ctx };
  };
  return {
    width: source.width,
    height: source.height,
    async encode(width, height, mime, quality) {
      const { canvas } = draw(width, height, mime === 'image/jpeg');
      const blob = await canvas.convertToBlob({ type: mime, quality });
      // Browsers that can't write a format quietly hand back a PNG.
      if (blob.type !== mime) {
        throw new AppError('unsupported', 'This browser can’t save WebP images.', 'Choose JPG or PNG instead, or use Chrome, Edge or Firefox.');
      }
      return new Uint8Array(await blob.arrayBuffer());
    },
    pixels: (width, height) => ({ data: draw(width, height, true).ctx.getImageData(0, 0, width, height).data, width, height }),
    close() {
      if (source instanceof ImageBitmap) source.close();
      else source.width = source.height = 1;
    },
  };
}

export const browserCodec: ImageCodec = {
  decode: async (file) => wrap(await createImageBitmap(file, { imageOrientation: 'from-image' })),
  async fromPixels({ data, width, height }) {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
    return wrap(canvas);
  },
};
