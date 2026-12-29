import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { fixHindi } from './pageLayout';

/** A stretch of text. Places and sizes are fractions of the page: x, width and size of its width, y of its height. */
export interface TextPiece {
  text: string;
  x: number;
  /** Top of the letters. */
  y: number;
  width: number;
  size: number;
  /** Radians, clockwise. */
  angle: number;
  /** The line ends here. */
  ends: boolean;
}
export interface PageLink {
  x: number;
  y: number;
  width: number;
  height: number;
  /** A web address, or a zero-based page of the same file. */
  to: string | number;
}
export interface PageText {
  pieces: TextPiece[];
  links: PageLink[];
}

export async function readPageText(page: PDFPageProxy, doc: PDFDocumentProxy): Promise<PageText> {
  const viewport = page.getViewport({ scale: 1 });
  const { width: w, height: h } = viewport;
  const [a, b, c, d, e, f] = viewport.transform as [number, number, number, number, number, number];
  const { items, styles } = await page.getTextContent();
  const pieces: TextPiece[] = [];
  for (const item of items) {
    if (!('str' in item) || (!item.str && !item.hasEOL)) continue;
    const [ia, ib, ic, id, ix, iy] = item.transform as [number, number, number, number, number, number];
    const size = Math.hypot(a * ic + c * id, b * ic + d * id);
    const angle = Math.atan2(b * ia + d * ib, a * ia + c * ib);
    const rise = size * (styles[item.fontName]?.ascent || 0.8);
    pieces.push({
      text: item.str,
      x: (a * ix + c * iy + e + rise * Math.sin(angle)) / w,
      y: (b * ix + d * iy + f - rise * Math.cos(angle)) / h,
      width: item.width / w,
      size: size / w,
      angle,
      ends: item.hasEOL,
    });
  }
  fixHindi(pieces);

  const links: PageLink[] = [];
  for (const note of await page.getAnnotations()) {
    if (note.subtype !== 'Link') continue;
    const to = /^(https?|mailto|tel):/i.test(note.url ?? '') ? (note.url as string) : await pageOf(note.dest, doc);
    if (to === null) continue;
    const [left, bottom, right, top] = note.rect as [number, number, number, number];
    const [x1, x2] = [a * left + c * bottom + e, a * right + c * top + e];
    const [y1, y2] = [b * left + d * bottom + f, b * right + d * top + f];
    links.push({ x: Math.min(x1, x2) / w, y: Math.min(y1, y2) / h, width: Math.abs(x2 - x1) / w, height: Math.abs(y2 - y1) / h, to });
  }
  return { pieces, links };
}

async function pageOf(dest: unknown, doc: PDFDocumentProxy): Promise<number | null> {
  try {
    const target = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(target)) return null;
    return typeof target[0] === 'number' ? target[0] : await doc.getPageIndex(target[0]);
  } catch {
    return null; // It points at a page that isn't there.
  }
}
