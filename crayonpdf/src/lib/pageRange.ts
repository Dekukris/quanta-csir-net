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
