import { degrees, PDFDocument } from 'pdf-lib';
import type { Size } from '../../lib/edit';
import type { SheetPlan } from './printPlan';

const MM = 72 / 25.4;
/** Points, upright. */
const PAPER: Record<string, [number, number]> = { A4: [595.28, 841.89], A3: [841.89, 1190.55], A5: [419.53, 595.28], letter: [612, 792], legal: [612, 1008] };

export interface PdfPrint {
  plan: SheetPlan;
  sizes: Size[];
  /** Empty for the pages' own size, or A4 where several share a sheet. */
  paper: string;
  auto: boolean;
  /** Millimetres. */
  margin: number;
  gap: number;
  actual: boolean;
  /** The drawn page, as a JPEG. */
  picture: (index: number) => Promise<Uint8Array>;
}

/** The same sheets that would be printed, as a PDF file. */
export async function sheetsToPdf({ plan, sizes, paper, auto, margin, gap, actual, picture }: PdfPrint): Promise<Blob> {
  const doc = await PDFDocument.create();
  const single = plan.columns * plan.rows === 1;
  for (const cells of plan.sheets) {
    const own = !paper && auto && single ? sizes[cells[0]!.index]! : null;
    const [short, long] = PAPER[paper] ?? PAPER.A4!;
    const page = doc.addPage(own ? [own.width, own.height] : plan.landscape ? [long, short] : [short, long]);
    const edge = margin * MM;
    const between = single ? 0 : gap * MM;
    const width = (page.getWidth() - 2 * edge - (plan.columns - 1) * between) / plan.columns;
    const height = (page.getHeight() - 2 * edge - (plan.rows - 1) * between) / plan.rows;
    for (const [i, { index, turned }] of cells.entries()) {
      const image = await doc.embedJpg(await picture(index));
      const size = sizes[index]!;
      const turn = turned && !own;
      const [across, down] = turn ? [size.height, size.width] : [size.width, size.height];
      const scale = actual ? 1 : Math.min(width / across, height / down);
      const x = edge + (i % plan.columns) * (width + between) + (width - across * scale) / 2;
      const y = page.getHeight() - edge - Math.floor(i / plan.columns) * (height + between) - (height + down * scale) / 2;
      // Turned clockwise about its corner, a picture hangs down from there. So it starts at the top.
      page.drawImage(image, { x, y: turn ? y + down * scale : y, width: size.width * scale, height: size.height * scale, rotate: degrees(turn ? -90 : 0) });
    }
  }
  return new Blob([(await doc.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}
