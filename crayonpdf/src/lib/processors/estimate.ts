import type { ImageSettings } from '../quality';
import { PDF_IMAGES } from '../quality';
import type { JobMap, Quality } from '../types';
import type { ImageCodec } from './codec';
import { imagesToPdf } from './imagesToPdf';
import { loadPdf, savePdf } from './pdfDoc';
import { findImages, longestSide, shrinkImage, tidy } from './pdfImages';
import { resizeImages } from './resize';
import { sample, SAMPLE } from './sample';
import { scanPages } from './scan';
import { planSplit } from './splitPlan';

const total = (files: { size: number }[]) => files.reduce((sum, f) => sum + f.size, 0);
const noop = () => {};

/** Work out a PDF's reduced size by trying its largest pictures and assuming the rest behave alike. */
async function reducedPdf(file: File, settings: ImageSettings, codec: ImageCodec) {
  const doc = await loadPdf(file);
  tidy(doc);
  const pages = doc.getPageCount();
  const images = findImages(doc).sort((a, b) => b.size - a.size);
  const packed = (await savePdf(doc)).size;
  const picked = images.slice(0, 5);
  const inches = longestSide(doc);
  let after = 0;
  for (const image of picked) after += (await shrinkImage(image, settings, inches, codec))?.bytes.length ?? image.size;
  const ratio = picked.length ? after / total(picked) : 1;
  return { bytes: packed - total(images) * (1 - ratio), pages };
}

const reducedOrOriginal = async (file: File, quality: Quality | undefined, codec: ImageCodec) => {
  const settings = PDF_IMAGES[quality ?? 'original'];
  if (settings) return reducedPdf(file, settings, codec);
  return { bytes: file.size, pages: (await loadPdf(file)).getPageCount() };
};

type Estimators = { [K in 'edit' | 'merge' | 'split' | 'compress' | 'imagesToPdf' | 'resize' | 'scan']: (payload: JobMap[K], codec: ImageCodec) => Promise<number> };

/** Rough output size in bytes, found by doing a small part of the real work. */
export const estimators: Estimators = {
  async edit({ file, pages, quality }, codec) {
    const reduced = await reducedOrOriginal(file, quality, codec);
    const pictures = new Set(pages.flatMap((p) => p.items.flatMap((i) => (i.kind === 'image' ? [i.src] : []))));
    return (reduced.bytes * pages.length) / reduced.pages + [...pictures].reduce((sum, src) => sum + src.length * 0.75, 0);
  },
  async merge({ items, quality }, codec) {
    let bytes = 0;
    for (const { file, skip } of items) {
      const reduced = await reducedOrOriginal(file, quality, codec);
      bytes += (reduced.bytes * (reduced.pages - skip.length)) / reduced.pages;
    }
    return bytes;
  },
  async split({ file, mode, quality }, codec) {
    const { bytes, pages } = await reducedOrOriginal(file, quality, codec);
    return planSplit(mode, pages).reduce((sum, part) => sum + (bytes * part.pages.length) / pages, 0);
  },
  async compress({ file, mode }, codec) {
    if (mode.kind === 'target') return Math.min(mode.bytes, file.size);
    return Math.min(file.size, (await reducedPdf(file, PDF_IMAGES[mode.quality]!, codec)).bytes);
  },
  async imagesToPdf({ files, options }, codec) {
    const picked = options.recompress ? sample(files) : files.filter((f) => f.type === 'image/webp').slice(0, SAMPLE);
    if (!options.recompress && picked.length === 0) return total(files) + files.length * 600;
    const { outputs } = await imagesToPdf({ files: picked, options }, noop, codec);
    const ratio = outputs[0]!.blob.size / total(picked);
    const scaledUp = options.recompress ? files : files.filter((f) => f.type === 'image/webp');
    return total(files) + total(scaledUp) * (ratio - 1);
  },
  async resize({ files, options }, codec) {
    if (options.mode.kind === 'target') return options.mode.bytes * files.length;
    const picked = sample(files);
    return (total((await resizeImages({ files: picked, options }, noop, codec)).outputs.map((o) => o.blob)) / picked.length) * files.length;
  },
  async scan({ pages, options }, codec) {
    const picked = sample(pages, 2);
    return (total((await scanPages({ pages: picked, options }, noop, codec)).outputs.map((o) => o.blob)) / picked.length) * pages.length;
  },
};
