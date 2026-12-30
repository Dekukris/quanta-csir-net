import type { Point } from './types';

/** Clockwise, in degrees. */
export type Turn = 0 | 90 | 180 | 270;

/**
 * Everything placed on a page is a box. Its corner (x, y) is in points from the top left of the page as the file
 * shows it, before any turning done here. Its contents are drawn in the box's own frame, which is rotated by
 * `angle` about that corner. That way something added to a turned page is upright, and turns with it later.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: Turn;
}
/** Added to every page at once, so adding it again replaces it. */
export type Stamp = 'number' | 'watermark';
export type Shape =
  /** `lines` is `text` after wrapping, worked out on screen so that the file breaks in the same places. */
  | { kind: 'text'; text: string; lines: string[]; size: number; color: string; bold?: boolean; opacity?: number; stamp?: Stamp }
  | { kind: 'highlight'; color: string }
  | { kind: 'box' | 'oval'; color: string; width: number; fill: boolean }
  /** Along the bottom or the middle of its box. */
  | { kind: 'underline' | 'strike'; color: string; width: number }
  /** For filling in forms. */
  | { kind: 'tick' | 'cross'; color: string; width: number }
  /** Ends are corners of the box, as 0 or 1. */
  | { kind: 'line'; color: string; width: number; arrow: boolean; from: Point; to: Point }
  /** Points run from 0 to 1 across the box. */
  | { kind: 'ink'; color: string; width: number; strokes: Point[][] }
  /** A PNG as a data URL. */
  | { kind: 'image'; src: string };
export type Item = Box & { id: string } & Shape;
export type TextItem = Extract<Item, { kind: 'text' }>;
export type ItemKind = Item['kind'];

export interface EditPage {
  id: string;
  /** Zero-based page in the original file. */
  src: number;
  turn: Turn;
  items: Item[];
}
export interface Size {
  width: number;
  height: number;
}

export const turned = (turn: Turn, by: number) => ((((turn + by) % 360) + 360) % 360) as Turn;

/** Rotate a vector clockwise, with y pointing down. */
export function rotate({ x, y }: Point, turn: Turn): Point {
  if (turn === 90) return { x: -y, y: x };
  if (turn === 180) return { x: -x, y: -y };
  if (turn === 270) return { x: y, y: -x };
  return { x, y };
}
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });

/** The box around some points, seen the right way up on a page that has been turned by `turn`. */
export function boxAround(points: Point[], turn: Turn): Box & { inside: Point[] } {
  const angle = turned(0, -turn);
  const local = points.map((p) => rotate(p, turn));
  const xs = local.map((p) => p.x);
  const ys = local.map((p) => p.y);
  // Not Math.min(...xs): a long drawing has more points than a call can take.
  const least = (all: number[]) => all.reduce((a, b) => Math.min(a, b));
  const most = (all: number[]) => all.reduce((a, b) => Math.max(a, b));
  const corner = { x: least(xs), y: least(ys) };
  const w = most(xs) - corner.x;
  const h = most(ys) - corner.y;
  const inside = local.map((p) => ({ x: w ? (p.x - corner.x) / w : 0, y: h ? (p.y - corner.y) / h : 0 }));
  return { ...rotate(corner, angle), w, h, angle, inside };
}

/** Slide a box by (dx, dy), but never so far that its middle leaves the page. */
export function moveBox<T extends Box>(box: T, by: Point, page: Size): T {
  const half = rotate({ x: box.w / 2, y: box.h / 2 }, box.angle);
  const middle = plus(plus(box, half), by);
  const kept = { x: Math.min(page.width, Math.max(0, middle.x)), y: Math.min(page.height, Math.max(0, middle.y)) };
  return { ...box, ...minus(kept, half) };
}

const MIN = 10;
export const keepsShape = ({ kind }: Shape) => kind === 'image' || kind === 'ink' || kind === 'tick' || kind === 'cross';
/** Drag the bottom right corner by a distance on the page. Pictures and drawings keep their shape. */
export function resizeItem(item: Item, by: Point): Item {
  const d = rotate(by, turned(0, -item.angle));
  if (keepsShape(item)) {
    const long = Math.max(item.w, item.h, 0.01);
    const scale = Math.max(MIN / long, (long + (item.w >= item.h ? d.x : d.y)) / long);
    return { ...item, w: item.w * scale, h: item.h * scale };
  }
  if (item.kind === 'text') return { ...item, w: Math.max(item.size * 2, item.w + d.x) };
  const min = item.kind === 'line' ? 0 : item.kind === 'underline' || item.kind === 'strike' ? 4 : MIN;
  return { ...item, w: Math.max(min, item.w + d.x), h: Math.max(min, item.h + d.y) };
}

/** Turn a page's own frame into the frame it's shown in, as an SVG transform. */
export const turnTransform = (turn: Turn, { width, height }: Size) =>
  ({ 0: '', 90: `translate(${height} 0) rotate(90)`, 180: `translate(${width} ${height}) rotate(180)`, 270: `translate(0 ${width}) rotate(270)` })[turn];
export const shownSize = (turn: Turn, { width, height }: Size): Size => (turn % 180 ? { width: height, height: width } : { width, height });

// ---- Text

export const FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';
export const LINE_HEIGHT = 1.2;
/** From the top of a line to its baseline, as a share of the text size. */
export const BASELINE = 0.95;

/** Text as a PNG with a clear background, `TEXT_MARGIN` times the text size larger than its box on every side. */
export type DrawText = (item: TextItem) => Promise<Uint8Array>;
export const TEXT_MARGIN = 0.5;

/** Break text into lines no wider than `width`. Words too long for a line are split. */
export function wrapText(text: string, width: number, measure: (text: string) => number): string[] {
  return text.replaceAll('\t', '    ').split(/\r\n|\r|\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';
    for (const part of paragraph.split(/( +)/)) {
      if (measure((line + part).trimEnd()) <= width) {
        line += part;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = '';
      for (const letter of letters(part.trimStart())) {
        if (line && measure(line + letter) > width) {
          lines.push(line);
          line = '';
        }
        line += letter;
      }
    }
    return [...lines, line.trimEnd()];
  });
}
/** Letters as people see them. Many scripts, and emoji, build one letter from several characters. */
const letters = (text: string) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);

// ---- Outlines, shared by the screen and the file

export type Path = ['M' | 'L', number, number][] | (['M' | 'L', number, number] | ['C', number, number, number, number, number, number] | ['Z'])[];
export const toSvg = (path: Path) => path.map(([op, ...n]) => op + n.map((v) => Math.round((v as number) * 100) / 100).join(' ')).join('');

/** The outline of a shape within its own box. Text and pictures have none. */
export function outline(item: Box & Shape): Path {
  const { w, h } = item;
  switch (item.kind) {
    case 'highlight':
    case 'box':
      return [['M', 0, 0], ['L', w, 0], ['L', w, h], ['L', 0, h], ['Z']];
    case 'underline': return [['M', 0, h], ['L', w, h]];
    case 'strike': return [['M', 0, h * 0.56], ['L', w, h * 0.56]];
    case 'tick': return [['M', 0, h * 0.55], ['L', w * 0.36, h * 0.95], ['L', w, h * 0.05]];
    case 'cross': return [['M', w * 0.06, h * 0.06], ['L', w * 0.94, h * 0.94], ['M', w * 0.94, h * 0.06], ['L', w * 0.06, h * 0.94]];
    case 'oval': {
      const [a, b] = [w / 2, h / 2];
      const k = 0.5523; // how far to pull a curve's handles to make a quarter circle
      return [
        ['M', w, b],
        ['C', w, b + b * k, a + a * k, h, a, h],
        ['C', a - a * k, h, 0, b + b * k, 0, b],
        ['C', 0, b - b * k, a - a * k, 0, a, 0],
        ['C', a + a * k, 0, w, b - b * k, w, b],
        ['Z'],
      ];
    }
    case 'line': {
      const from = { x: item.from.x * w, y: item.from.y * h };
      const to = { x: item.to.x * w, y: item.to.y * h };
      const path: Path = [['M', from.x, from.y], ['L', to.x, to.y]];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (!item.arrow || !length) return path;
      const head = Math.min(6 + item.width * 3, length);
      const back = { x: ((from.x - to.x) / length) * head, y: ((from.y - to.y) / length) * head };
      const wing = (side: 1 | -1): Point => ({ x: to.x + back.x * 0.87 - side * back.y * 0.5, y: to.y + back.y * 0.87 + side * back.x * 0.5 });
      return [...path, ['M', wing(1).x, wing(1).y], ['L', to.x, to.y], ['L', wing(-1).x, wing(-1).y]] as Path;
    }
    case 'ink':
      return item.strokes.flatMap((stroke) => smooth(stroke.map((p) => ({ x: p.x * w, y: p.y * h })))) as Path;
    default:
      return [];
  }
}

/** A curve that passes midway between neighbouring points, which takes the corners out of hand drawing. */
function smooth(points: Point[]): Path {
  const first = points[0];
  if (!first) return [];
  if (points.length < 3) {
    const last = points.at(-1)!;
    return [['M', first.x, first.y], ['L', last.x, last.y]]; // a dot is a line to itself with round ends
  }
  const path: (['M' | 'L', number, number] | ['C', number, number, number, number, number, number])[] = [['M', first.x, first.y]];
  let at = first;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const next = points[i + 1]!;
    const end = i === points.length - 2 ? next : { x: (p.x + next.x) / 2, y: (p.y + next.y) / 2 };
    path.push(['C', at.x + ((p.x - at.x) * 2) / 3, at.y + ((p.y - at.y) * 2) / 3, end.x + ((p.x - end.x) * 2) / 3, end.y + ((p.y - end.y) * 2) / 3, end.x, end.y]);
    at = end;
  }
  return path;
}

/** Take away what an eraser touches: whole pen strokes, marks and shapes, but not text or pictures. The same list comes back if it touches nothing. */
export function rubOut(items: Item[], at: Point, reach: number): Item[] {
  let changed = false;
  const kept = items.flatMap((item): Item[] => {
    if (item.kind === 'text' || item.kind === 'image') return [item];
    const p = rotate(minus(at, item), turned(0, -item.angle));
    if (p.x < -reach || p.y < -reach || p.x > item.w + reach || p.y > item.h + reach) return [item];
    if (item.kind === 'ink') {
      const strokes = item.strokes.filter((s) => !touches(outline({ ...item, strokes: [s] }), p, reach));
      if (strokes.length === item.strokes.length) return [item];
      changed = true;
      return strokes.length ? [{ ...item, strokes }] : [];
    }
    if (item.kind !== 'highlight' && !('fill' in item && item.fill) && !touches(outline(item), p, reach)) return [item];
    changed = true;
    return [];
  });
  return changed ? kept : items;
}
function touches(path: Path, p: Point, reach: number) {
  let from: Point = { x: 0, y: 0 };
  let start = from;
  const near = (a: Point, b: Point) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) <= reach;
  };
  for (const [op, ...n] of path as [string, ...number[]][]) {
    if (op === 'M') {
      start = from = { x: n[0]!, y: n[1]! };
      continue;
    }
    if (op !== 'C') {
      const to = op === 'Z' ? start : { x: n[0]!, y: n[1]! };
      if (near(from, to)) return true;
      from = to;
      continue;
    }
    const begin = from;
    for (let i = 1; i <= 8; i++) {
      const [t, u] = [i / 8, 1 - i / 8];
      const along = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
      const to = { x: along(begin.x, n[0]!, n[2]!, n[4]!), y: along(begin.y, n[1]!, n[3]!, n[5]!) };
      if (near(from, to)) return true;
      from = to;
    }
  }
  return false;
}

export const pageNumber = (index: number, count: number) => `${index + 1} / ${count}`;
/** Page numbers follow along when pages are moved or removed. Ones reworded by hand are left alone. */
export function renumber(pages: EditPage[]): EditPage[] {
  return pages.map((page, i) => {
    const text = pageNumber(i, pages.length);
    const old = page.items.some((t) => t.kind === 'text' && t.stamp === 'number' && t.text !== text && /^\d+ \/ \d+$/.test(t.text));
    return old ? { ...page, items: page.items.map((t) => (t.kind === 'text' && t.stamp === 'number' && /^\d+ \/ \d+$/.test(t.text) ? { ...t, text, lines: [text] } : t)) } : page;
  });
}

/** Moves something new down or up from where it would go until it isn't on top of anything. */
export function freeSpot(items: Item[], box: Box, size: Size): Box {
  const area = (b: Box) => {
    const far = rotate({ x: b.w, y: b.h }, b.angle);
    return { left: Math.min(b.x, b.x + far.x), right: Math.max(b.x, b.x + far.x), top: Math.min(b.y, b.y + far.y), bottom: Math.max(b.y, b.y + far.y) };
  };
  const taken = items.filter((i) => !(i.kind === 'text' && i.stamp === 'watermark')).map(area);
  for (const step of [0, 1, -1, 2, -2, 3, -3]) {
    const by = rotate({ x: 0, y: step * (box.h * 0.5 + 6) }, box.angle);
    const spot = { ...box, x: box.x + by.x, y: box.y + by.y };
    const a = area(spot);
    if (a.left < 0 || a.top < 0 || a.right > size.width || a.bottom > size.height) continue;
    if (!taken.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)) return spot;
  }
  return box;
}

/** The same words on every page: numbers along the bottom, or a watermark across the middle. */
export function stampPages(pages: EditPage[], sizes: Size[], make: (index: number, shown: Size) => { text: string; size: number; color: string; bold?: boolean; opacity?: number; at: 'bottom' | 'middle'; stamp: Stamp }, measure: (text: string, size: number, bold?: boolean) => number): EditPage[] {
  return pages.map((page, i) => {
    const size = sizes[page.src]!;
    const shown = shownSize(page.turn, size);
    const { at, ...look } = make(i, shown);
    const w = measure(look.text, look.size, look.bold) + 2;
    const h = look.size * LINE_HEIGHT;
    // Placed as the page is seen, then carried into the page's own frame.
    const corner = { x: (shown.width - w) / 2, y: at === 'bottom' ? shown.height - h - 18 : (shown.height - h) / 2 };
    const back = turned(0, -page.turn);
    const spot = rotate(corner, back);
    const shift = { 0: { x: 0, y: 0 }, 90: { x: 0, y: size.height }, 180: { x: size.width, y: size.height }, 270: { x: size.width, y: 0 } }[page.turn];
    return { ...page, items: [...page.items.filter((t) => !(t.kind === 'text' && t.stamp === look.stamp)), { id: crypto.randomUUID(), kind: 'text', x: spot.x + shift.x, y: spot.y + shift.y, w, h, angle: back, lines: [look.text], ...look }] };
  });
}

export const newPages = (count: number): EditPage[] => Array.from({ length: count }, (_, src) => ({ id: `p${src}`, src, turn: 0, items: [] }));
export const isChanged = (pages: EditPage[], count: number) => pages.length !== count || pages.some((p, i) => p.src !== i || p.turn !== 0 || p.items.length > 0);
