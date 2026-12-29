import type { PDFDocument } from 'pdf-lib';
import { baseName, formatBytes } from '../format';
import { PDF_IMAGES, type ImageSettings } from '../quality';
import type { JobMap, JobResult, OnProgress } from '../types';
import { badTarget, searchLevel, type ImageCodec } from './codec';
import { loadPdf, savePdf } from './pdfDoc';
import { findImages, longestSide, reduceImages, replaceImage, shrinkImage, tidy, type PdfImage, type SmallerImage } from './pdfImages';
import { sample } from './sample';

/** One dial from "smallest" (0) to "nearly untouched" (1), moving resolution and quality together. */
const settingsAt = (level: number): ImageSettings => ({ dpi: 50 + level * 200, quality: 0.08 + level * 0.82 });

const encodeAll = async (images: PdfImage[], settings: ImageSettings, inches: number, codec: ImageCodec, onImage: () => void) => {
  const out: (SmallerImage | null)[] = [];
  for (const image of images) {
    onImage();
    out.push(await shrinkImage(image, settings, inches, codec));
  }
  return out;
};
const totalSize = (images: PdfImage[], smaller: (SmallerImage | null)[]) =>
  images.reduce((sum, image, i) => sum + (smaller[i]?.bytes.length ?? image.size), 0);

async function fitTarget(doc: PDFDocument, target: number, codec: ImageCodec, onProgress: OnProgress): Promise<Blob> {
  tidy(doc);
  const untouched = await savePdf(doc);
  const images = findImages(doc);
  if (untouched.size <= target || images.length === 0) return untouched;
  const inches = longestSide(doc);
  const rest = untouched.size - images.reduce((sum, i) => sum + i.size, 0);
  // JPEG sizes shift the file's own bookkeeping by a few bytes, so aim slightly under.
  const room = target * 0.995 - rest;
  // Searching with every picture would take minutes on a long photo album. A few spread-out pictures show
  // which level to aim for; full passes then confirm it, moving the aim if the sample wasn't typical.
  const picked = sample([...images].sort((x, y) => y.size - x.size), 4);
  const sampled = picked.length < images.length;
  const total = picked.length * 9 + (sampled ? images.length * 2 : 0);
  let done = 0;
  const tick = () => onProgress(0.1 + 0.8 * Math.min(1, done++ / total), 'Finding the best quality that fits');

  let best: (SmallerImage | null)[] | null = null;
  let bestSize = -1;
  const fullPass = async (level: number) => {
    const attempt = await encodeAll(images, settingsAt(level), inches, codec, tick);
    const size = totalSize(images, attempt);
    if (size <= room && size > bestSize) [best, bestSize] = [attempt, size];
    return { attempt, size };
  };
  let aim = room;
  for (let pass = 0; pass < (sampled ? 3 : 1); pass++) {
    const share = totalSize(picked, []) / totalSize(images, []);
    const level = await searchLevel(aim * share, async (l) => totalSize(picked, await encodeAll(picked, settingsAt(l), inches, codec, tick)));
    const { size } = await fullPass(level ?? 0);
    if (level === null || (size <= room && size > room * 0.85)) break;
    aim *= (room / size) * 0.98;
  }
  const chosen: (SmallerImage | null)[] = best ?? (await fullPass(0)).attempt;
  images.forEach((image, i) => {
    const smaller = chosen[i];
    if (smaller) replaceImage(doc.context, image, smaller);
  });
  onProgress(0.95, 'Saving');
  return savePdf(doc);
}

export async function compressPdf({ file, mode }: JobMap['compress'], onProgress: OnProgress, codec: ImageCodec): Promise<JobResult> {
  if (mode.kind === 'target' && !(mode.bytes > 0)) throw badTarget();
  onProgress(0, `Opening ${file.name}`);
  const doc = await loadPdf(file);
  const notes: string[] = [];
  let blob: Blob;
  if (mode.kind === 'preset') {
    await reduceImages(doc, PDF_IMAGES[mode.quality]!, codec, (i, total) => onProgress(0.1 + (0.8 * i) / total, `Picture ${i + 1} of ${total}`));
    onProgress(0.95, 'Saving');
    tidy(doc);
    blob = await savePdf(doc);
  } else {
    blob = file.size <= mode.bytes ? file : await fitTarget(doc, mode.bytes, codec, onProgress);
    if (file.size <= mode.bytes) notes.push(`“${file.name}” is already under ${formatBytes(mode.bytes)}, so nothing was changed.`);
    else if (Math.min(blob.size, file.size) > mode.bytes) {
      notes.push(
        `“${file.name}” can’t get down to ${formatBytes(mode.bytes)}. This is as small as it goes without turning its text into pictures.`,
      );
    }
  }
  if (blob !== file && blob.size >= file.size) {
    blob = file;
    if (mode.kind === 'preset') notes.push(`“${file.name}” is already as small as this setting can make it, so nothing was changed.`);
  }
  // A copy with no link to the original file, so the result survives the original being moved.
  const out = blob === file ? new Blob([await file.arrayBuffer()], { type: 'application/pdf' }) : blob;
  return { outputs: [{ name: `${baseName(file.name)}-compressed.pdf`, blob: out }], notes, before: file.size };
}
