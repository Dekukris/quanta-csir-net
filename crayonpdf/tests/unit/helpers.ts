import { readFileSync } from 'node:fs';
import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { DecodedImage, ImageCodec } from '../../src/lib/processors/codec';
import type { RenderEnv } from '../../src/lib/processors/pdfToImages';

export const bytesOf = (name: string) => new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));
export const fixture = (name: string, as = name) => new File([bytesOf(name)], as);

export const renderEnv: RenderEnv = {
  open: (data, password) =>
    pdfjs.getDocument({
      data,
      password,
      fontExtraProperties: true, // names and styles, for turning a PDF into a Word file
      verbosity: 0,
      standardFontDataUrl: new URL('../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).pathname,
    }).promise,
  createCanvas: (w, h) => createCanvas(w, h) as unknown as OffscreenCanvas,
  toJpeg: async (canvas, quality) => {
    const buffer = (canvas as unknown as Canvas).toBuffer('image/jpeg', Math.round(quality * 100));
    return new Uint8Array(buffer);
  },
};

type Source = Canvas | Awaited<ReturnType<typeof loadImage>>;
const wrap = (image: Source): DecodedImage => {
  const draw = (width: number, height: number, white: boolean) => {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (white) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);
    return canvas;
  };
  return {
    width: image.width,
    height: image.height,
    async encode(width, height, mime, quality) {
      const canvas = draw(width, height, mime === 'image/jpeg');
      return new Uint8Array(mime === 'image/png' ? canvas.toBuffer(mime) : canvas.toBuffer(mime as 'image/jpeg', Math.round(quality * 100)));
    },
    pixels: (width, height) => ({ data: draw(width, height, true).getContext('2d').getImageData(0, 0, width, height).data as Uint8ClampedArray, width, height }),
    close() {},
  };
};
export const codec: ImageCodec = {
  decode: async (file) => wrap(await loadImage(Buffer.from(await file.arrayBuffer()))),
  async fromPixels({ data, width, height }) {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    image.data.set(data);
    ctx.putImageData(image, 0, 0);
    return wrap(canvas);
  },
};

/** Text of each page, in order. */
export async function pageTexts(blob: Blob): Promise<string[]> {
  const doc = await renderEnv.open(new Uint8Array(await blob.arrayBuffer()));
  const texts = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    texts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(''));
  }
  await doc.loadingTask.destroy();
  return texts;
}

export type Color = 'red' | 'green' | 'blue' | 'yellow' | 'white' | 'other';
export function nameColor([r, g, b]: ArrayLike<number> & Iterable<number>): Color {
  if (r! > 235 && g! > 235 && b! > 235) return 'white';
  if (r! > 180 && g! > 170 && b! < 110) return 'yellow';
  if (r! > 180 && g! < 90) return 'red';
  if (g! > 120 && r! < 90) return 'green';
  if (b! > 180 && r! < 90) return 'blue';
  return 'other';
}

/** Colours at the centre of each quarter: top-left, top-right, bottom-left, bottom-right. */
export async function quarters(source: Blob): Promise<Color[]> {
  const image = await loadImage(Buffer.from(await source.arrayBuffer()));
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  return [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([x, y]) =>
    nameColor(ctx.getImageData(Math.floor(image.width * x!), Math.floor(image.height * y!), 1, 1).data),
  );
}
