import type { Size } from '../../lib/edit';
import type { Part } from '../../lib/processors/pdfToImages';
import type { Point } from '../../lib/types';

export const GAP = 10;
const MAX_WIDTH = 880;
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5];

export interface Layout {
  /** Every page is shown equally wide, so a wide page doesn't leave the others tiny. */
  width: number;
  left: number;
  tops: number[];
  heights: number[];
  /** Size of everything that scrolls. */
  total: { width: number; height: number };
}
/** Room at the top and bottom, to scroll the first and last lines out from under the buttons. */
export interface Room {
  top: number;
  bottom: number;
}

/** Everything but the room grows with the zoom, so a layout looks just like a smaller one that was stretched. */
export function layOut(sizes: Size[], screen: number, zoom: number, room: Room = { top: 0, bottom: 0 }): Layout {
  const edge = (screen < 640 ? 0 : 24) * zoom; // a phone's screen is all for the page
  const width = Math.min(screen - (2 * edge) / zoom, MAX_WIDTH) * zoom;
  const tops: number[] = [];
  const heights: number[] = [];
  let at = room.top + (edge && GAP * zoom);
  for (const size of sizes) {
    const height = (width * size.height) / size.width;
    tops.push(at);
    heights.push(height);
    at += height + GAP * zoom;
  }
  const full = Math.max(screen, width + 2 * edge);
  return { width, left: (full - width) / 2, tops, heights, total: { width: full, height: at + room.bottom } };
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

/** The page that fills most of the space between two heights. The first of them, if several do. */
export function pageInView(layout: Layout, from: number, to: number): number {
  const { tops, heights } = layout;
  let best = pageAt(layout, from);
  let most = 0;
  for (let i = best; i < tops.length && tops[i]! < to; i++) {
    const seen = Math.min(to, tops[i]! + heights[i]!) - Math.max(from, tops[i]!);
    if (seen > most + 1) [best, most] = [i, seen];
  }
  return best;
}

export const closerZoom = (zoom: number) => ZOOMS.find((z) => z > zoom + 0.01) ?? ZOOMS.at(-1)!;
export const furtherZoom = (zoom: number) => ZOOMS.findLast((z) => z < zoom - 0.01) ?? ZOOMS[0]!;

/** How far the pages are turned for reading, clockwise. */
export type Turn = 0 | 90 | 180 | 270;
/** A spot on a page, as shares of its size, once the page has been turned. */
export const turnSpot = ({ x, y }: Point, turn: Turn): Point => ({ 0: { x, y }, 90: { x: 1 - y, y: x }, 180: { x: 1 - x, y: 1 - y }, 270: { x: y, y: 1 - x } })[turn];
/** Part of a turned page, as part of the page before it was turned. */
export function unturn(part: Part, turn: Turn): Part {
  const back = ((360 - turn) % 360) as Turn;
  const [a, b] = [turnSpot(part, back), turnSpot({ x: part.x + part.w, y: part.y + part.h }, back)];
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}
