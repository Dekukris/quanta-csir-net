import type { PDFPageProxy } from 'pdfjs-dist';
import type { Box, OwnPicture } from '../edit';
import { times, type Matrix, type Ops, type Steps } from './matrix';

/**
 * Finds the pictures a page already has, so that they can be moved. A picture is known by where it's drawn: the
 * matrix that takes a square of 1 by 1, standing on its bottom left corner, to the page as it's shown.
 */
export type OwnPictureBox = Box & Omit<OwnPicture, 'src'>;

/** The same place, give or take rounding. */
export const samePlace = (a: ArrayLike<number>, b: ArrayLike<number>) => [0, 1, 2, 3, 4, 5].every((i) => Math.abs(a[i]! - b[i]!) < 0.1);

type Area = [left: number, top: number, right: number, bottom: number];
const around = ([x0, y0, x1, y1]: ArrayLike<number> & Iterable<number>, m: Matrix): Area => {
  const xs = [x0, x1].flatMap((x) => [y0, y1].map((y) => m[0] * x! + m[2] * y! + m[4]));
  const ys = [x0, x1].flatMap((x) => [y0, y1].map((y) => m[1] * x! + m[3] * y! + m[5]));
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const CURVES = new Set([2, 3]); // in the lists of points that pdf.js makes of a path

/** Follows a page's instructions, as far as it takes to know where its pictures go. */
class Walk {
  #at: Matrix;
  #seen: Area;
  /** Cut to something other than a rectangle. */
  #shaped = false;
  #pending = false;
  #saved: [Matrix, Area, boolean][] = [];
  #inside = 0;
  readonly #ops: Ops;

  constructor(ops: Ops, start: Matrix, page: { width: number; height: number }) {
    this.#ops = ops;
    this.#at = start;
    this.#seen = [0, 0, page.width, page.height];
  }

  get inside() {
    return this.#inside > 0;
  }
  get seen() {
    return { area: this.#seen, shaped: this.#shaped };
  }

  /** Take one step. Gives the places of the pictures it draws, except those inside forms and annotations. */
  step(fn: number, args: unknown[]): Matrix[] {
    const ops = this.#ops;
    if (fn === ops.save) this.#saved.push([this.#at, this.#seen, this.#shaped]);
    else if (fn === ops.restore) [this.#at, this.#seen, this.#shaped] = this.#saved.pop() ?? [this.#at, this.#seen, this.#shaped];
    else if (fn === ops.paintFormXObjectBegin || fn === ops.beginAnnotation) this.#inside++;
    else if (fn === ops.paintFormXObjectEnd || fn === ops.endAnnotation) this.#inside--;
    if (this.inside) return [];
    if (fn === ops.transform) this.#at = times(this.#at, args as Matrix);
    else if (fn === ops.clip || fn === ops.eoClip) this.#pending = true;
    else if (fn === ops.constructPath) {
      if (this.#pending) this.#cut(args);
      this.#pending = false;
    } else if (fn === ops.paintImageXObject) return [this.#at];
    else if (fn === ops.paintImageXObjectRepeat) {
      const [, w, h, spots] = args as [string, number, number, ArrayLike<number>];
      return Array.from({ length: spots.length / 2 }, (_, i) => times(this.#at, [w, 0, 0, h, spots[2 * i]!, spots[2 * i + 1]!]));
    }
    return [];
  }

  #cut([, data, bounds]: unknown[]) {
    if (!bounds) return;
    const area = around(bounds as Area, this.#at);
    const s = this.#seen;
    this.#seen = [Math.max(s[0], area[0]), Math.max(s[1], area[1]), Math.min(s[2], area[2]), Math.min(s[3], area[3])];
    const points = (data as [ArrayLike<number> | null] | null)?.[0];
    const slanted = Math.min(Math.abs(this.#at[0]), Math.abs(this.#at[1])) > 0.001;
    if (slanted || (points && curved(points))) this.#shaped = true;
  }
}
/** Whether a path has curves in it. Each kind of step is followed by its own number of points. */
function curved(points: ArrayLike<number>) {
  const lengths = [2, 2, 6, 4, 0];
  for (let i = 0; i < points.length; i += 1 + (lengths[points[i]!] ?? Infinity)) if (CURVES.has(points[i]!)) return true;
  return false;
}

const ofPage = (page: PDFPageProxy, ops: Ops) => {
  const { transform, width, height } = page.getViewport({ scale: 1 });
  return new Walk(ops, transform as Matrix, { width, height });
};

/** The pictures that can be moved. Backgrounds and scans that fill the page aren't among them. */
export async function readPictures(page: PDFPageProxy, ops: Ops): Promise<OwnPictureBox[]> {
  const { fnArray, argsArray }: Steps = await page.getOperatorList();
  const { width, height } = page.getViewport({ scale: 1 });
  const walk = ofPage(page, ops);
  const found: OwnPictureBox[] = [];
  fnArray.forEach((fn, i) => {
    for (const at of walk.step(fn, (argsArray[i] ?? []) as unknown[])) {
      const box = boxOf(at, walk.seen);
      if (box && Math.max(box.w, box.h) > 6 && box.w * box.h < width * height * 0.8) found.push(box);
    }
  });
  return found;
}

function boxOf(at: Matrix, { area, shaped }: Walk['seen']): OwnPictureBox | null {
  const [w, h] = [Math.hypot(at[0], at[1]), Math.hypot(at[2], at[3])];
  if (shaped || w < 1 || h < 1) return null;
  const square = Math.abs(at[0] * at[2] + at[1] * at[3]) < 0.01 * w * h;
  const mirrored = at[0] * at[3] - at[1] * at[2] > 0; // y points down on the page
  if (!square || mirrored) return null;
  const angle = ((Math.round((Math.atan2(at[1], at[0]) * 1800) / Math.PI) / 10) % 360 + 360) % 360;
  const whole = { x: at[4] + at[2], y: at[5] + at[3], w, h, angle, at };
  if (angle % 90) return whole;
  // Only part of it may show.
  const [ux, uy, vx, vy] = [at[0] / w, at[1] / w, -at[2] / h, -at[3] / h]; // along its top, and down its side
  const corners = [[area[0], area[1]], [area[2], area[3]]].map(([x, y]) => [((x! - whole.x) * ux + (y! - whole.y) * uy) / w, ((x! - whole.x) * vx + (y! - whole.y) * vy) / h]);
  const within = (n: number) => Math.min(1, Math.max(0, n));
  const [left, right] = corners.map((c) => within(c[0]!)).sort((a, b) => a - b) as [number, number];
  const [top, bottom] = corners.map((c) => within(c[1]!)).sort((a, b) => a - b) as [number, number];
  const crop = { x: left, y: top, w: right - left, h: bottom - top };
  if (crop.w * w < 2 || crop.h * h < 2) return null;
  if (crop.w > 0.99 && crop.h > 0.99) return whole;
  return { x: whole.x + left * w * ux + top * h * vx, y: whole.y + left * w * uy + top * h * vy, w: crop.w * w, h: crop.h * h, angle, at, crop };
}

/** For drawing the page without some of its pictures, or with nothing but one. */
export function pictureFilter(page: PDFPageProxy, ops: Ops, places: Matrix[], keep: 'others' | 'these') {
  const walk = ofPage(page, ops);
  const chosen = (at: Matrix) => places.some((p) => samePlace(p, at)) === (keep === 'these');
  const setting = new Set([ops.dependency, ops.save, ops.restore, ops.transform, ops.clip, ops.eoClip]);
  let next = 0;
  let last = true;
  let put: (() => void) | null = null;
  const restore = () => {
    put?.();
    put = null;
  };
  const filter = (step: number, { fnArray, argsArray }: Steps) => {
    if (step < next) return last; // asked again after waiting for a picture
    restore();
    next = step + 1;
    const fn = fnArray[step]!;
    const args = (argsArray[step] ?? []) as unknown[];
    const wasInside = walk.inside;
    const drawn = walk.step(fn, args);
    if (drawn.length) {
      const kept = drawn.map(chosen);
      last = kept.includes(true);
      if (last && kept.includes(false)) {
        // One step draws the same picture in several places.
        const spots = args[3] as Float32Array;
        argsArray[step] = [args[0], args[1], args[2], spots.filter((_, i) => kept[i >> 1])];
        put = () => (argsArray[step] = args);
      }
    } else if (keep === 'others') last = true;
    else last = !wasInside && !walk.inside && (setting.has(fn) || (fn === ops.constructPath && args[0] === ops.endPath));
    return last;
  };
  return { filter, restore };
}

/** Draws a page so that a box on it fills the canvas, the right way up. */
export function viewportOf(page: PDFPageProxy, { x, y, w, h, angle }: Box, scale: number) {
  const view = page.getViewport({ scale: 1 }).clone();
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const inward = times([cos, -sin, sin, cos, 0, 0], [1, 0, 0, 1, -x, -y]);
  const transform = times(times([scale, 0, 0, scale, 0, 0], inward), view.transform as Matrix);
  return Object.assign(view, { transform, width: w * scale, height: h * scale, scale }) as typeof view;
}
