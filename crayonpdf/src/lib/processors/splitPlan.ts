import { AppError } from '../errors';
import { padIndex } from '../format';
import { parseRanges, rangeLabel, rangeToIndices } from '../pageRange';
import type { SplitMode } from '../types';

// Separate from split.ts so the screen can preview a split without loading pdf-lib.
export interface SplitPart {
  label: string;
  /** Zero-based. */
  pages: number[];
}

/** Work out which pages go in which file. Shared by the preview and the worker so they always agree. */
export function planSplit(mode: SplitMode, pageCount: number): SplitPart[] {
  const all = Array.from({ length: pageCount }, (_, i) => i);
  if (mode.kind === 'each') return all.map((p) => ({ label: `page-${padIndex(p + 1, pageCount)}`, pages: [p] }));
  if (mode.kind === 'every') {
    if (!Number.isInteger(mode.size) || mode.size < 1) {
      throw new AppError('bad-range', 'Enter how many pages each file should have.', 'Use a whole number, 1 or more.');
    }
    const parts: SplitPart[] = [];
    for (let start = 0; start < pageCount; start += mode.size) {
      const pages = all.slice(start, start + mode.size);
      const from = padIndex(start + 1, pageCount);
      const to = padIndex(start + pages.length, pageCount);
      parts.push({ label: `pages-${from === to ? from : `${from}-${to}`}`, pages });
    }
    return parts;
  }
  const ranges = parseRanges(mode.ranges, pageCount);
  if (mode.combine) return [{ label: 'extract', pages: ranges.flatMap(rangeToIndices) }];
  return ranges.map((r) => ({ label: `pages-${rangeLabel(r)}`, pages: rangeToIndices(r) }));
}
