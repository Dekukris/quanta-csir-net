import {
  appendBezierCurve, beginText, clip, closePath, endPath, concatTransformationMatrix, degrees, drawObject, endText, fill, lineTo, moveTo, PDFArray,
  PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFOperator, PDFOperatorNames, popGraphicsState, pushGraphicsState, setCharacterSpacing, setCharacterSqueeze, setFillingRgbColor, setFontAndSize, setGraphicsState, setLineCap,
  setLineJoin, setLineWidth, setStrokingRgbColor, setTextMatrix, setTextRenderingMode, setTextRise, showText, StandardFonts, stroke, TextRenderingMode,
  type PDFFont, type PDFImage, type PDFPage, type PDFRef,
} from 'pdf-lib';
import { BASELINE, isItalic, LINE_HEIGHT, outline, ownLetters, rotate, TEXT_MARGIN, turned, type Box, type Gone, type DrawText, type Item, type OwnPicture, type Path, type TextItem, type Turn } from '../edit';
import { AppError } from '../errors';
import { baseName } from '../format';
import { PDF_IMAGES } from '../quality';
import type { JobMap, JobResult, OnProgress } from '../types';
import type { ImageCodec } from './codec';
import { bytesPerLetter, cutOut, dropPictures } from './cutText';
import { times, type Matrix } from './matrix';
import { samePlace } from './pictures';
import { NO_CODE } from './textRuns';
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
  const covered: number[] = [];
  const lost: number[] = [];
  for (const [i, { src, turn, items, gone = [], pulled = [] }] of pages.entries()) {
    const page = originals[src]!;
    const own = items.flatMap((item) => (item.kind === 'image' && item.own ? [item.own.at] : []));
    if (gone.length || pulled.length || own.length) {
      const done = pen.cut(page, src, gone, pulled, own);
      if (!done.text) covered.push(i + 1);
      if (!done.pictures) lost.push(i + 1);
    }
    if (items.length || gone.length || pulled.length) {
      onProgress((i / pages.length) * 0.6, `Page ${i + 1} of ${pages.length}`);
      await pen.draw(page, items);
    }
    if (turn) page.setRotation(degrees(turned(ownTurn(page), turn)));
  }
  if (covered.length) notes.push(`On page ${covered.join(', ')} the old text couldn’t be taken out. It’s covered in white and stays in the file underneath, where others can find it.`);
  if (lost.length) notes.push(`On page ${lost.join(', ')} a picture couldn’t be taken from its place, so it stays where it was.`);
  if (pen.shared) notes.push('A picture you removed is also listed for other pages, so a copy stays inside the file, out of sight.');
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

/** Plain, bold, italic, both. */
const STANDARD = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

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
  /** True once a removed picture had to stay in the file. */
  shared = false;
  readonly #doc: PDFDocument;
  readonly #drawText: DrawText;
  #fonts = new Map<StandardFonts, Promise<PDFFont>>();
  #faint = new Map<number, PDFRef>();
  #multiply?: PDFRef;
  #images = new Map<string, PDFImage>();
  /** The page's own fonts, by the page and the instruction that used them. */
  #own = new Map<string, { font: string; bytes: 1 | 2; page: PDFPage }>();

  /** The names of the page's own pictures, by where they were drawn. */
  #pictures: { page: PDFPage; at: Matrix; name: string }[] = [];

  constructor(doc: PDFDocument, drawText: DrawText) {
    this.#doc = doc;
    this.#drawText = drawText;
  }

  /**
   * Take some of a page's own text and pictures out of the file, and find the pictures in `own`. Text that can't be
   * taken out is covered up. Tells what worked.
   */
  cut(page: PDFPage, src: number, gone: Gone[], pulled: Matrix[], own: Matrix[]) {
    const toFile = pageMatrix(page);
    const all = [...pulled, ...own];
    const found = cutOut(this.#doc, page, gone.flatMap((g) => g.shows), gone[0]?.total ?? 0, all.map((at, i) => ({ at: times(toFile, at), out: i < pulled.length })));
    found.pictures.forEach((name, i) => name && this.#pictures.push({ page, at: all[i]!, name }));
    const kept = new Set(found.pictures.slice(pulled.length));
    const unused = found.pictures.slice(0, pulled.length).filter((name): name is string => !!name && !kept.has(name) && !found.left.has(name));
    if (unused.length && dropPictures(this.#doc, page, unused)) this.shared = true;
    return { text: !gone.length || this.#cutText(page, src, gone, found.fonts), pictures: !found.pictures.includes(null) };
  }

  #cutText(page: PDFPage, src: number, gone: Gone[], uses: Map<number, string> | null) {
    for (const [show, font] of uses ?? []) {
      const bytes = bytesPerLetter(page, font);
      if (bytes) this.#own.set(`${src}/${show}`, { font, bytes, page });
    }
    if (uses) return true;
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...pageMatrix(page)), setFillingRgbColor(1, 1, 1));
    for (const { w, h, ...box } of gone) page.pushOperators(pushGraphicsState(), this.#frame(box), ...trace([['M', 0, 0], ['L', w, 0], ['L', w, h], ['L', 0, h], ['Z']]), fill(), popGraphicsState());
    page.pushOperators(popGraphicsState());
    return false;
  }

  #frame({ x, y, angle }: Omit<Box, 'w' | 'h'>) {
    const across = rotate({ x: 1, y: 0 }, angle);
    return concatTransformationMatrix(across.x, across.y, -across.y, across.x, x, y);
  }

  async draw(page: PDFPage, items: Item[]) {
    // The first call also closes off the page's own drawing state, so it can't affect ours.
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...pageMatrix(page)));
    for (const item of items) {
      page.pushOperators(pushGraphicsState(), this.#frame(item));
      if (item.kind === 'text') await this.#text(page, item);
      else if (item.kind === 'image' && item.own) this.#ownPicture(page, item.own, item.w, item.h);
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
    if (this.#written(page, item)) return;
    const face = STANDARD[item.font?.face ?? 'sans'][(item.bold ? 1 : 0) + (item.font && isItalic(item.font) ? 2 : 0)]!;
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

  /** Text that replaces the page's own is written in the same font, if it has the letters. */
  #written(page: PDFPage, item: TextItem) {
    const own = item.font && this.#own.get(`${item.font.src}/${item.font.show}`);
    const lines = own?.page === page && ownLetters(item);
    if (!own || !lines) return false;
    const { track, space, stretch, slant, glyphs } = item.font!;
    const blank = glyphs[' ']?.[0];
    const { context } = this.#doc;
    page.pushOperators(beginText(), setFillingRgbColor(...hex(item.color)), setFontAndSize(own.font, item.size), setCharacterSpacing(track * item.size),
      PDFOperator.of(PDFOperatorNames.SetWordSpacing, [PDFNumber.of(0)]), setCharacterSqueeze(stretch * 100), setTextRenderingMode(TextRenderingMode.Fill), setTextRise(0));
    lines.forEach((letters, i) => {
      const parts = context.obj([]) as PDFArray;
      let codes = '';
      const flush = () => codes && parts.push(PDFHexString.of(codes));
      for (const { code } of letters.slice(0, -1)) {
        if (code !== NO_CODE) codes += code.toString(16).padStart(own.bytes * 2, '0');
        const gap = code === NO_CODE ? glyphs[' ']![1] + track + space : code === blank ? space : 0;
        if (!gap) continue;
        flush();
        codes = '';
        parts.push(PDFNumber.of(Math.round(-gap * 1e5) / 100));
      }
      flush();
      page.pushOperators(setTextMatrix(1, 0, slant, -1, 0, item.size * (BASELINE + i * LINE_HEIGHT)), PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [parts]));
    });
    page.pushOperators(endText());
    return true;
  }

  async #image(page: PDFPage, src: string, x: number, y: number, w: number, h: number) {
    let image = this.#images.get(src);
    if (!image) this.#images.set(src, (image = await this.#doc.embedPng(src)));
    this.#place(page, image, x, y, w, h);
  }

  /** One of the page's own pictures, exactly as it is in the file. */
  #ownPicture(page: PDFPage, { at, crop = { x: 0, y: 0, w: 1, h: 1 } }: OwnPicture, w: number, h: number) {
    const known = this.#pictures.find((p) => p.page === page && samePlace(p.at, at));
    if (!known) return;
    const [W, H] = [w / crop.w, h / crop.h];
    page.pushOperators(...trace([['M', 0, 0], ['L', w, 0], ['L', w, h], ['L', 0, h], ['Z']]), clip(), endPath(),
      concatTransformationMatrix(W, 0, 0, -H, -crop.x * W, -crop.y * H + H), drawObject(known.name));
  }

  #place(page: PDFPage, image: PDFImage, x: number, y: number, w: number, h: number) {
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, -h, x, y + h), drawObject(page.node.newXObject('Crayon', image.ref)), popGraphicsState());
  }
}
