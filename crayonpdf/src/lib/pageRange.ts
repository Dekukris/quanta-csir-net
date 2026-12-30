import { AppError } from './errors';

const badRange = (message: string, hint = 'Use page numbers and dashes, like 1-3, 5, 8-10.') =>
  new AppError('bad-range', message, hint);

export interface PageRange {
  /** 1-based, inclusive. `from` can be greater than `to`, which means "in reverse order". */
  from: number;
  to: number;
}

/** Parse "1-3, 5, 8-" into ranges. An open end ("8-") runs to the last page; an open start ("-3") begins at page 1. */
export function parseRanges(input: string, pageCount: number): PageRange[] {
  const parts = input
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw badRange('Enter the pages you want.');
  return parts.map((part) => {
    const match = /^(\d+)?\s*([-–—])?\s*(\d+)?$/.exec(part);
    if (!match || (!match[1] && !match[3])) throw badRange(`“${part}” isn’t a page range.`);
    const [, a, dash, b] = match;
    if (!dash && a && b) throw badRange(`“${part}” isn’t a page range.`, 'Put a comma or a dash between page numbers.');
    const from = a ? Number(a) : 1;
    const to = b ? Number(b) : dash ? pageCount : from;
    for (const n of [from, to]) {
      if (n < 1) throw badRange('Page numbers start at 1.');
      if (n > pageCount) {
        throw badRange(
          `There’s no page ${n}.`,
          pageCount === 1 ? 'This file has only 1 page.' : `Choose pages between 1 and ${pageCount}.`,
        );
      }
    }
    return { from, to };
  });
}

/** Zero-based page indices for one range, in the order the user typed it. */
export function rangeToIndices({ from, to }: PageRange): number[] {
  const step = from <= to ? 1 : -1;
  return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step - 1);
}

export const rangeLabel = ({ from, to }: PageRange) => (from === to ? `${from}` : `${from}-${to}`);

/** "1-3, 5" from zero-based pages, in page order. */
export function toRanges(pages: Iterable<number>): string {
  const runs: PageRange[] = [];
  for (const page of [...new Set(pages)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last?.to === page) last.to = page + 1;
    else runs.push({ from: page + 1, to: page + 1 });
  }
  return runs.map(rangeLabel).join(', ');
}

/** What was typed, with one more page or one fewer. Something that can't be read yet counts as nothing chosen. */
export function togglePage(input: string, page: number, pageCount: number): string {
  let pages = new Set<number>();
  try {
    pages = new Set(parseRanges(input, pageCount).flatMap(rangeToIndices));
  } catch { /* start again with this page */ }
  if (!pages.delete(page)) pages.add(page);
  return toRanges(pages);
}

export interface PagePart {
  /** As typed, so either can be empty for a moment. */
  from: string;
  to: string;
}
/** The whole file in `count` parts, as even as they can be. */
export function evenParts(pageCount: number, count: number): PagePart[] {
  const parts = Math.max(1, Math.min(count, pageCount));
  const start = (i: number) => Math.floor((i * pageCount) / parts) + 1;
  return Array.from({ length: parts }, (_, i) => ({ from: `${start(i)}`, to: `${start(i + 1) - 1}` }));
}
