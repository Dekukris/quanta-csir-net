import {
  appendBezierCurve, beginText, closePath, concatTransformationMatrix, degrees, drawObject, endText, fill, lineTo, moveTo, PDFArray,
  PDFDict, PDFDocument, PDFName, popGraphicsState, pushGraphicsState, setFillingRgbColor, setFontAndSize, setGraphicsState, setLineCap,
  setLineJoin, setLineWidth, setStrokingRgbColor, setTextMatrix, showText, StandardFonts, stroke,
  type PDFFont, type PDFImage, type PDFOperator, type PDFPage, type PDFRef,
} from 'pdf-lib';
import { BASELINE, LINE_HEIGHT, outline, TEXT_MARGIN, turned, type DrawText, type Item, type Path, type TextItem, type Turn } from '../edit';
import { AppError } from '../errors';
import { baseName } from '../format';
import { PDF_IMAGES } from '../quality';
import type { JobMap, JobResult, OnProgress } from '../types';
import type { ImageCodec } from './codec';
import { copyPagesInto, flattenForm, formNote, loadPdf, prepareSource, savePdf } from './pdfDoc';
import { reduceImages } from './pdfImages';

const name = (n: string) => PDFName.of(n);

/** Add what was drawn, then turn, reorder and remove pages. */
export async function editPdf({ file, pages, quality }: JobMap['edit'], onProgress: OnProgress, codec: ImageCodec, drawText: DrawText): Promise<JobResult> {
  if (pages.length === 0) throw new AppError('empty', 'There are no pages left.', 'Undo a removal so there’s at least one page, then try again.');
  onProgress(0, `Opening ${file.name}`);
  let doc = await loadPdf(file);
  const originals = doc.getPages();
  const notes: string[] = [];
  const removing = pages.length < originals.length;
  // Fillable fields sit on top of the page and would hide anything drawn over them.
  const formed = removing ? prepareSource(doc) : pages.some((p) => p.items.length > 0 && hasFields(originals[p.src]!)) && flattenForm(doc);
  if (formed) notes.push(formNote(file.name));

  const pen = new Pen(doc, drawText);
  for (const [i, { src, turn, items }] of pages.entries()) {
    const page = originals[src]!;
    if (items.length) {
      onProgress((i / pages.length) * 0.6, `Page ${i + 1} of ${pages.length}`);
      await pen.draw(page, items);
    }
    if (turn) page.setRotation(degrees(turned(ownTurn(page), turn)));
  }
  if (pen.pictured) notes.push('Some of your text uses letters that PDF’s built-in font doesn’t have. It’s saved as a picture, so it looks right but can’t be searched or copied.');

  if (removing) {
    // Copied into a new file, so that nothing from a removed page is left inside.
    const out = await PDFDocument.create();
    await copyPagesInto(out, doc, pages.map((p) => p.src));
    doc = out;
  } else if (pages.some((p, i) => p.src !== i)) reorder(doc, pages.map((p) => originals[p.src]!));

  onProgress(0.7, 'Saving');
  const settings = PDF_IMAGES[quality];
  if (settings) {
    await doc.flush();
    await reduceImages(doc, settings, codec, (i, total) => onProgress(0.7 + (0.25 * i) / total, `Picture ${i + 1} of ${total}`));
  }
  return { outputs: [{ name: `${baseName(file.name)}-edited.pdf`, blob: await savePdf(doc) }], notes };
}

function hasFields(page: PDFPage) {
  const annots = page.node.lookup(name('Annots'));
  return annots instanceof PDFArray && annots.asArray().some((_, i) => {
    const annot = annots.lookup(i);
    return annot instanceof PDFDict && annot.lookup(name('Subtype')) === name('Widget');
  });
}

/** Put the pages in a new order in place, which keeps bookmarks, links and fillable fields working. */
function reorder(doc: PDFDocument, pages: PDFPage[]) {
  const root = doc.catalog.Pages();
  for (const { node } of pages) {
    // Pages may inherit these from a group they're about to leave.
    for (const key of ['Resources', 'MediaBox', 'CropBox', 'Rotate'].map(name)) {
      const value = node.get(key) ?? node.getInheritableAttribute(key);
      if (value) node.set(key, value);
    }
    node.set(name('Parent'), doc.catalog.get(name('Pages'))!);
  }
  root.set(name('Kids'), doc.context.obj(pages.map((p) => p.ref)));
  root.set(name('Count'), doc.context.obj(pages.length));
}

const ownTurn = (page: PDFPage): Turn => {
  const { angle } = page.getRotation();
  return angle % 90 ? 0 : turned(0, angle); // viewers ignore odd angles
};

/** From points on the page as it's shown, y down, to the file's own coordinates. Must agree with pdf.js's viewport. */
function pageMatrix(page: PDFPage): [number, number, number, number, number, number] {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const left = Math.max(media.x, crop.x);
  const bottom = Math.max(media.y, crop.y);
  const right = Math.min(media.x + media.width, crop.x + crop.width);
  const top = Math.min(media.y + media.height, crop.y + crop.height);
  const unit = page.node.lookup(name('UserUnit'));
  const s = 1 / (Number(unit?.toString()) || 1);
  switch (ownTurn(page)) {
    case 90: return [0, s, s, 0, left, bottom];
    case 180: return [-s, 0, 0, s, right, bottom];
    case 270: return [0, -s, -s, 0, right, top];
    default: return [s, 0, 0, -s, left, top];
  }
}

const hex = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255) as [number, number, number];
const trace = (path: Path) =>
  (path as [string, ...number[]][]).map(([op, ...n]): PDFOperator => {
    if (op === 'M') return moveTo(n[0]!, n[1]!);
    if (op === 'L') return lineTo(n[0]!, n[1]!);
    if (op === 'C') return appendBezierCurve(n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!);
    return closePath();
  });

class Pen {
  /** True once some text had to be drawn as a picture. */
  pictured = false;
  readonly #doc: PDFDocument;
  readonly #drawText: DrawText;
  #fonts = new Map<StandardFonts, Promise<PDFFont>>();
  #faint = new Map<number, PDFRef>();
  #multiply?: PDFRef;
  #images = new Map<string, PDFImage>();

  constructor(doc: PDFDocument, drawText: DrawText) {
    this.#doc = doc;
    this.#drawText = drawText;
  }

  async draw(page: PDFPage, items: Item[]) {
    // The first call also closes off the page's own drawing state, so it can't affect ours.
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...pageMatrix(page)));
    for (const item of items) {
      const [cos, sin] = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[item.angle] as [number, number];
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(cos, sin, -sin, cos, item.x, item.y));
      if (item.kind === 'text') await this.#text(page, item);
      else if (item.kind === 'image') await this.#image(page, item.src, 0, 0, item.w, item.h);
      else this.#shape(page, item);
      page.pushOperators(popGraphicsState());
    }
    page.pushOperators(popGraphicsState());
  }

  #shape(page: PDFPage, item: Exclude<Item, { kind: 'text' | 'image' }>) {
    const path = trace(outline(item));
    if (item.kind === 'highlight') {
      this.#multiply ??= this.#doc.context.register(this.#doc.context.obj({ Type: 'ExtGState', BM: 'Multiply' }));
      page.pushOperators(setGraphicsState(page.node.newExtGState('Crayon', this.#multiply)), setFillingRgbColor(...hex(item.color)), ...path, fill());
    } else if ('fill' in item && item.fill) {
      page.pushOperators(setFillingRgbColor(...hex(item.color)), ...path, fill());
    } else {
      page.pushOperators(setStrokingRgbColor(...hex(item.color)), setLineWidth(item.width), setLineCap(1), setLineJoin(1), ...path, stroke());
    }
  }

  async #text(page: PDFPage, item: TextItem) {
    const face = item.bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
    if (!this.#fonts.has(face)) this.#fonts.set(face, this.#doc.embedFont(face));
    const font = await this.#fonts.get(face)!;
    if (item.opacity !== undefined && item.opacity < 1) {
      let faint = this.#faint.get(item.opacity);
      if (!faint) this.#faint.set(item.opacity, (faint = this.#doc.context.register(this.#doc.context.obj({ Type: 'ExtGState', ca: item.opacity }))));
      page.pushOperators(setGraphicsState(page.node.newExtGState('Crayon', faint)));
    }
    let encoded;
    try {
      encoded = item.lines.map((line) => font.encodeText(line));
    } catch {
      this.pictured = true;
      const m = item.size * TEXT_MARGIN;
      const png = await this.#doc.embedPng(await this.#drawText(item));
      return this.#place(page, png, -m, -m, item.w + 2 * m, item.h + 2 * m);
    }
    page.pushOperators(
      beginText(), setFillingRgbColor(...hex(item.color)), setFontAndSize(page.node.newFontDictionary('Crayon', font.ref), item.size),
      ...encoded.flatMap((line, i) => [setTextMatrix(1, 0, 0, -1, 0, item.size * (BASELINE + i * LINE_HEIGHT)), showText(line)]),
      endText(),
    );
  }

  async #image(page: PDFPage, src: string, x: number, y: number, w: number, h: number) {
    let image = this.#images.get(src);
    if (!image) this.#images.set(src, (image = await this.#doc.embedPng(src)));
    this.#place(page, image, x, y, w, h);
  }

  #place(page: PDFPage, image: PDFImage, x: number, y: number, w: number, h: number) {
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, -h, x, y + h), drawObject(page.node.newXObject('Crayon', image.ref)), popGraphicsState());
  }
}
