import type { Size } from '../../lib/edit';

export const GAP = 12;
const MAX_WIDTH = 880;
/** Room to scroll the last lines out from under the page and zoom buttons. */
const BOTTOM = 68;
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5];

export interface Layout {
  /** Every page is drawn equally wide, so a wide page doesn't leave the others tiny. */
  width: number;
  left: number;
  tops: number[];
  heights: number[];
  /** Size of everything that scrolls. */
  total: { width: number; height: number };
}

export function layOut(sizes: Size[], screen: number, zoom: number): Layout {
  const edge = screen < 640 ? 8 : 24;
  const width = Math.round(Math.min(screen - 2 * edge, MAX_WIDTH) * zoom);
  const tops: number[] = [];
  const heights: number[] = [];
  let at = GAP;
  for (const size of sizes) {
    const height = Math.round((width * size.height) / size.width);
    tops.push(at);
    heights.push(height);
    at += height + GAP;
  }
  const full = Math.max(screen, width + 2 * edge);
  return { width, left: Math.round((full - width) / 2), tops, heights, total: { width: full, height: at + BOTTOM } };
}

/** The page at this height, or the nearest one above it. */
export function pageAt({ tops }: Layout, y: number): number {
  let low = 0;
  let high = tops.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (tops[middle]! <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

export const closerZoom = (zoom: number) => ZOOMS.find((z) => z > zoom + 0.01) ?? ZOOMS.at(-1)!;
export const furtherZoom = (zoom: number) => ZOOMS.findLast((z) => z < zoom - 0.01) ?? ZOOMS[0]!;
export const limitZoom = (zoom: number) => Math.min(ZOOMS.at(-1)!, Math.max(ZOOMS[0]!, zoom));
