import { PDFDocument } from 'pdf-lib';
import { AppError } from '../errors';
import { baseName } from '../format';
import type { JobMap, JobResult, OnProgress } from '../types';
import { copyPagesInto, formNote, loadPdf, prepareSource, savePdf } from './pdfDoc';

export async function mergePdfs({ items }: JobMap['merge'], onProgress: OnProgress): Promise<JobResult> {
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
  const first = items[0]!.file.name;
  return { outputs: [{ name: `${baseName(first)}-merged.pdf`, blob: await savePdf(out) }], notes };
}
