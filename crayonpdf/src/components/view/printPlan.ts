import type { Size } from '../../lib/edit';
import { parseRanges, rangeToIndices } from '../../lib/pageRange';

export type Which = 'all' | 'this' | 'odd' | 'even' | 'some';
export type Orientation = 'auto' | 'portrait' | 'landscape';
export type PerSheet = 1 | 2 | 4 | 6 | 9;

/** Zero-based pages to print. `range` is only read for "some", and throws when it makes no sense. */
export function choosePages(which: Which, count: number, current: number, range: string): number[] {
  if (which === 'this') return [current];
  if (which === 'some') return range.trim() ? parseRanges(range, count).flatMap(rangeToIndices) : [];
  const all = Array.from({ length: count }, (_, i) => i);
  return which === 'all' ? all : all.filter((i) => (i % 2 === 0) === (which === 'odd'));
}

/** Zero-based pages back to text: [0, 1, 2, 4] becomes "1-3, 5". */
export function describePages(pages: number[]): string {
  const runs: [number, number][] = [];
  for (const page of [...new Set(pages)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && last[1] === page - 1) last[1] = page;
    else runs.push([page, page]);
  }
  return runs.map(([from, to]) => (from === to ? `${from + 1}` : `${from + 1}-${to + 1}`)).join(', ');
}

const isWide = ({ width, height }: Size) => width > height;

export interface SheetPlan {
  landscape: boolean;
  columns: number;
  rows: number;
  sheets: { index: number; turned: boolean }[][];
}

export function planSheets(pages: number[], sizes: Size[], perSheet: PerSheet, orientation: Orientation, reverse: boolean): SheetPlan {
  const firstWide = pages.length > 0 && isWide(sizes[pages[0]!]!);
  // Two or six pages only fit side by side on paper that lies the other way.
  const landscape = orientation === 'auto' ? firstWide !== (perSheet === 2 || perSheet === 6) : orientation === 'landscape';
  const [few, many] = { 1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3] }[perSheet] as [number, number];
  const sheets: SheetPlan['sheets'] = [];
  for (let at = 0; at < pages.length; at += perSheet) {
    // Browsers can't mix paper directions reliably, so a page that lies the other way is turned to fill the sheet.
    sheets.push(pages.slice(at, at + perSheet).map((index) => ({ index, turned: perSheet === 1 && orientation === 'auto' && isWide(sizes[index]!) !== landscape })));
  }
  if (reverse) sheets.reverse();
  return { landscape, columns: landscape ? many : few, rows: landscape ? few : many, sheets };
}
