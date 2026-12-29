import { PDFDocument } from 'pdf-lib';
import { baseName } from '../format';
import type { JobMap, JobResult, OnProgress } from '../types';
import { copyPagesInto, formNote, loadPdf, prepareSource, savePdf } from './pdfDoc';
import { planSplit } from './splitPlan';

export async function splitPdf({ file, mode }: JobMap['split'], onProgress: OnProgress): Promise<JobResult> {
  onProgress(0, `Opening ${file.name}`);
  const src = await loadPdf(file);
  const parts = planSplit(mode, src.getPageCount());
  const notes = prepareSource(src) ? [formNote(file.name)] : [];
  const stem = baseName(file.name);
  const used = new Map<string, number>();
  const outputs = [];
  for (const [i, part] of parts.entries()) {
    onProgress((i + 0.5) / (parts.length + 0.5), `Writing file ${i + 1} of ${parts.length}`);
    const out = await PDFDocument.create();
    await copyPagesInto(out, src, part.pages);
    // The same range typed twice must not give two files the same name.
    const seen = (used.get(part.label) ?? 0) + 1;
    used.set(part.label, seen);
    const suffix = seen > 1 ? `-${seen}` : '';
    outputs.push({ name: `${stem}-${part.label}${suffix}.pdf`, blob: await savePdf(out) });
  }
  return { outputs, notes };
}
