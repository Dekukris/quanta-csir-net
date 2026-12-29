import type { PDFPageProxy } from 'pdfjs-dist';
import { toAppError } from '../errors';
import { baseName } from '../format';
import type { JobMap, JobResult, OnProgress } from '../types';
import { safeScale } from './codec';
import { makeDocx, makePptx } from './officeFiles';
import { readLayout, type TextBox } from './pageLayout';
import { openPdf, type RenderEnv } from './pdfToImages';

export interface OfficePage {
  width: number;
  height: number;
  boxes: TextBox[];
  /** Everything on the page that isn't editable text, as a JPG. */
  picture: Uint8Array | null;
}

/** Text becomes text boxes that can be edited. Everything else on the page becomes a picture behind them. */
export async function pdfToOffice({ file, format }: JobMap['pdfToOffice'], onProgress: OnProgress, env: RenderEnv, ops: Record<string, number>): Promise<JobResult> {
  onProgress(0, `Opening ${file.name}`);
  const doc = await openPdf(file, env);
  try {
    const pages: OfficePage[] = [];
    const pictures: number[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress(((n - 1) / doc.numPages) * 0.95, `Reading page ${n} of ${doc.numPages}`);
      const page = await doc.getPage(n);
      const { inBackground, ...layout } = await readLayout(page, ops);
      if (layout.boxes.length === 0) pictures.push(n);
      pages.push({ ...layout, picture: await drawRest(page, inBackground, env) });
      page.cleanup();
    }
    onProgress(0.95, 'Saving');
    const blob = await (format === 'docx' ? makeDocx : makePptx)(pages);
    const notes = pictures.length === 0 ? []
      : [pictures.length === doc.numPages ? 'No editable text was found, so the pages are pictures. This is normal for scans.' : `Page ${pictures.join(', ')} had no editable text, so it’s a picture.`];
    return { outputs: [{ name: `${baseName(file.name)}.${format}`, blob }], notes };
  } catch (error) {
    throw toAppError(error, file.name);
  } finally {
    await doc.loadingTask.destroy();
  }
}

async function drawRest(page: PDFPageProxy, inBackground: (step: number) => boolean, env: RenderEnv) {
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: safeScale(width, height, 150 / 72) });
  const canvas = env.createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff', operationsFilter: inBackground }).promise;
  const pixels = new Uint32Array(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  const picture = pixels.some((p) => p !== 0xffffffff) ? await env.toJpeg(canvas, 0.85) : null;
  canvas.width = canvas.height = 1;
  return picture;
}
