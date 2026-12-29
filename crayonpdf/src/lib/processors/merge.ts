import { PDFDocument } from 'pdf-lib';
import { AppError } from '../errors';
import { baseName } from '../format';
import { PDF_IMAGES } from '../quality';
import type { JobMap, JobResult, OnProgress } from '../types';
import type { ImageCodec } from './codec';
import { copyPagesInto, formNote, loadPdf, prepareSource, savePdf } from './pdfDoc';
import { reduceImages } from './pdfImages';

export async function mergePdfs({ items, quality }: JobMap['merge'], onProgress: OnProgress, codec?: ImageCodec): Promise<JobResult> {
  const out = await PDFDocument.create();
  const notes: string[] = [];
  for (const [i, { file, skip }] of items.entries()) {
    onProgress(i / (items.length + 1), `Adding ${file.name}`);
    const src = await loadPdf(file);
    const skipped = new Set(skip);
    const keep = src.getPageIndices().filter((p) => !skipped.has(p));
    if (keep.length === 0) continue;
    if (prepareSource(src)) notes.push(formNote(file.name));
    await copyPagesInto(out, src, keep);
  }
  if (out.getPageCount() === 0) {
    throw new AppError('empty', 'There are no pages left to merge.', 'Put back at least one page, then try again.');
  }
  onProgress(items.length / (items.length + 1), 'Saving');
  const settings = PDF_IMAGES[quality ?? 'original'];
  if (settings && codec) {
    await reduceImages(out, settings, codec, (i, total) => onProgress((items.length + i / total) / (items.length + 1), `Picture ${i + 1} of ${total}`));
  }
  const first = items[0]!.file.name;
  return { outputs: [{ name: `${baseName(first)}-merged.pdf`, blob: await savePdf(out) }], notes };
}
