import {
  ParseSpeeds,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
  PDFString,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
import { errors, toAppError } from '../errors';

const name = (n: string) => PDFName.of(n);
const PAGE_MARKER = 'crayon-page:';

function hasPdfHeader(bytes: Uint8Array): boolean {
  // Readers accept a header anywhere in the first 1024 bytes.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  return head.includes('%PDF-');
}

export async function loadPdf(file: File): Promise<PDFDocument> {
  if (file.size === 0) throw errors.empty(file.name);
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasPdfHeader(bytes)) throw errors.unsupported(file.name, 'a PDF file');
    const doc = await PDFDocument.load(bytes, { updateMetadata: false, parseSpeed: ParseSpeeds.Fastest });
    if (doc.getPageCount() === 0) throw errors.corrupt(file.name);
    return doc;
  } catch (error) {
    const known = toAppError(error, file.name);
    // pdf-lib reports damage in dozens of ways. If it couldn't open the file, the file is the problem.
    throw known.code === 'unknown' ? errors.corrupt(file.name) : known;
  }
}

function annotationsOf(page: PDFPage): PDFDict[] {
  const annots = page.node.lookup(name('Annots'));
  if (!(annots instanceof PDFArray)) return [];
  const found: PDFDict[] = [];
  for (let i = 0; i < annots.size(); i++) {
    const annot = annots.lookup(i);
    if (annot instanceof PDFDict) found.push(annot);
  }
  return found;
}

/** The array holding an internal link's destination, wherever the annotation keeps it. */
function destinationOf(annot: PDFDict): PDFArray | undefined {
  const direct = annot.lookup(name('Dest'));
  if (direct instanceof PDFArray) return direct;
  const action = annot.lookup(name('A'));
  if (action instanceof PDFDict && action.lookup(name('S')) === name('GoTo')) {
    const target = action.lookup(name('D'));
    if (target instanceof PDFArray) return target;
  }
  return undefined;
}

/** Turn fillable fields into plain page content. Returns true if there were any. */
export function flattenForm(doc: PDFDocument): boolean {
  let hadForm = false;
  try {
    if (doc.catalog.has(name('AcroForm')) && doc.getForm().getFields().length > 0) {
      hadForm = true;
      doc.getForm().flatten({ updateFieldAppearances: false });
    }
  } catch {
    // A broken form must not stop the job; the fields' own appearances are still copied.
  }
  return hadForm;
}

/**
 * Get a source document ready for `copyPagesInto`.
 *
 * Annotations point back at pages (links to other pages, `/P`, article beads). pdf-lib follows every
 * reference when it copies, so without this step a one-page extract of a report with a linked table of
 * contents silently carries every other page inside it: bigger files, and a privacy leak.
 * Links between pages are swapped for markers here and reconnected after the copy.
 *
 * Returns true if the file had fillable fields, which are flattened so their values stay visible.
 */
export function prepareSource(doc: PDFDocument): boolean {
  const hadForm = flattenForm(doc);
  const pages = doc.getPages();
  const indexByRef = new Map<PDFRef, number>(pages.map((p, i) => [p.ref, i]));
  for (const page of pages) {
    page.node.delete(name('B'));
    for (const annot of annotationsOf(page)) {
      annot.delete(name('P'));
      const dest = destinationOf(annot);
      const target: PDFObject | undefined = dest && dest.size() > 0 ? dest.get(0) : undefined;
      if (dest && target instanceof PDFRef) {
        dest.set(0, PDFString.of(`${PAGE_MARKER}${indexByRef.get(target) ?? -1}`));
      }
    }
  }
  return hadForm;
}

/** Copy pages from a prepared source, keeping links that still have somewhere to go. */
export async function copyPagesInto(out: PDFDocument, src: PDFDocument, indices: number[]): Promise<void> {
  const copies = await out.copyPages(src, indices);
  const newPageByIndex = new Map<number, PDFPage>();
  copies.forEach((page, i) => {
    out.addPage(page);
    const original = indices[i]!;
    if (!newPageByIndex.has(original)) newPageByIndex.set(original, page);
  });

  for (const page of copies) {
    const annots = page.node.lookup(name('Annots'));
    if (!(annots instanceof PDFArray)) continue;
    for (let i = annots.size() - 1; i >= 0; i--) {
      const annot = annots.lookup(i);
      if (!(annot instanceof PDFDict)) continue;
      const dest = destinationOf(annot);
      const marker = dest && dest.size() > 0 ? dest.get(0) : undefined;
      if (!dest || !(marker instanceof PDFString)) continue;
      const text = marker.asString();
      if (!text.startsWith(PAGE_MARKER)) continue;
      const target = newPageByIndex.get(Number(text.slice(PAGE_MARKER.length)));
      if (target) dest.set(0, target.ref);
      else annots.remove(i);
    }
  }
}

export async function savePdf(doc: PDFDocument): Promise<Blob> {
  doc.setProducer('CrayonPDF');
  doc.setModificationDate(new Date());
  const bytes = await doc.save({ objectsPerTick: 500 });
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

export const formNote = (file: string) =>
  `“${file}” had fillable fields. Their contents are kept, but they can no longer be edited.`;
