import type { PDFPageProxy } from 'pdfjs-dist';
import { fixHindi } from './pageLayout';

/**
 * Finds the text a page already has, so that it can be changed. A PDF has no paragraphs, only instructions to show
 * some letters at some place. Those that carry on from each other in one style make a run, which is what's edited.
 */

/** One "show text" instruction: its number among the page's own, and how far it moves along, in thousandths of the text size. */
export type Show = [index: number, advance: number];
/** For each letter: its code in the file, its width as a share of the text size, and what to draw on screen. */
export type Glyphs = Record<string, [code: number, width: number, char: string]>;

/** The code of a letter that's only a gap. */
export const NO_CODE = -1;

export interface TextRun {
  text: string;
  /** Start of the baseline, in points from the top left of the page as the file shows it. */
  x: number;
  y: number;
  width: number;
  size: number;
  /** Degrees, clockwise. */
  angle: number;
  color: string;
  bold: boolean;
  italic: boolean;
  face: 'sans' | 'serif' | 'mono';
  shows: Show[];
  /** Key in `fonts`. */
  font: string;
  /** Extra room after each letter and each space, as a share of the text size. */
  track: number;
  space: number;
  /** How much letters are widened. */
  stretch: number;
  /** How far letters lean, for fonts that are slanted by the page. */
  slant: number;
}
export interface PageRuns {
  runs: TextRun[];
  /** How many "show text" instructions the page has, to check that the file agrees. */
  shows: number;
  /** The letters each font is known to have, because the page uses them. */
  fonts: Record<string, Glyphs>;
}

type Matrix = [number, number, number, number, number, number];
const times = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
const START: Matrix = [1, 0, 0, 1, 0, 0];

interface Glyph { originalCharCode: number; fontChar: string; unicode: string; width: number; isSpace: boolean; accent?: unknown; isInFont?: boolean }
interface Font { name?: string; bold?: boolean; italic?: boolean; vertical?: boolean; isType3Font?: boolean; isSerifFont?: boolean; isMonospace?: boolean; fallbackName?: string; fontMatrix?: number[]; data?: Uint8Array }
type Ops = Record<string, number>;
interface Steps { fnArray: number[]; argsArray: unknown[] }

const toHex = (args: unknown[]) =>
  typeof args[0] === 'string' ? args[0].slice(0, 7) : `#${args.slice(0, 3).map((v) => Math.round(Number(v)).toString(16).padStart(2, '0')).join('')}`;

interface Shown { index: number; at: Matrix; size: number; font: string; color: string | null; mode: number; glyphs: (number | Glyph | null)[]; charSpacing: number; wordSpacing: number; stretch: number; rise: number }

/** Follow the page's instructions. `show` gets each one that shows text, except those inside forms and annotations. */
function follow({ fnArray, argsArray }: Steps, ops: Ops, viewport: Matrix, fontOf: (id: string) => Font | null, show: (s: Shown, step: number) => number) {
  let now = { at: viewport, color: '#000000' as string | null, mode: 0, leading: 0, font: '', size: 0, charSpacing: 0, wordSpacing: 0, stretch: 1, rise: 0 };
  const saved: (typeof now)[] = [];
  let line = START; // where the line starts
  let place = START; // where the next letter goes
  let inside = 0;
  let index = 0;
  const move = (x: number, y: number) => (place = line = times(line, [1, 0, 0, 1, x, y]));
  fnArray.forEach((fn, step) => {
    const args = (argsArray[step] ?? []) as never[];
    switch (fn) {
      case ops.save: saved.push({ ...now }); break;
      case ops.restore: now = saved.pop() ?? now; break;
      case ops.transform: now.at = times(now.at, [...(args as Iterable<number>)] as Matrix); break;
      case ops.paintFormXObjectBegin: saved.push({ ...now }); inside++; break;
      case ops.paintFormXObjectEnd: now = saved.pop() ?? now; inside--; break;
      case ops.beginAnnotation: saved.push({ ...now }); inside++; break;
      case ops.endAnnotation: now = saved.pop() ?? now; inside--; break;
      case ops.beginText: place = line = START; break;
      case ops.setTextMatrix: place = line = [...((typeof args[0] === 'number' ? args : args[0]) as Iterable<number>)] as Matrix; break;
      case ops.setCharSpacing: now.charSpacing = args[0]!; break;
      case ops.setWordSpacing: now.wordSpacing = args[0]!; break;
      case ops.setHScale: now.stretch = args[0]! / 100; break;
      case ops.setTextRise: now.rise = args[0]!; break;
      case ops.setFont: now.font = args[0]!; now.size = args[1]!; break;
      case ops.setGState:
        for (const [key, value] of (args[0] ?? []) as [string, [string, number]][]) if (key === 'Font') [now.font, now.size] = value;
        break;
      case ops.setLeading: now.leading = -args[0]!; break;
      case ops.setLeadingMoveText: now.leading = args[1]!; move(args[0]!, args[1]!); break;
      case ops.moveText: move(args[0]!, args[1]!); break;
      case ops.nextLine: move(0, now.leading); break;
      case ops.setTextRenderingMode: now.mode = args[0]!; break;
      case ops.setFillRGBColor: now.color = toHex(args); break;
      case ops.setFillColorN: case ops.setFillTransparent: now.color = null; break;
      case ops.showText: {
        if (inside) break;
        const glyphs = (args.at(-1) ?? []) as Shown['glyphs'];
        const along = show({ ...now, index: index++, at: times(now.at, place), glyphs }, step);
        if (!fontOf(now.font)?.vertical) place = times(place, [1, 0, 0, 1, along * now.stretch, 0]);
        break;
      }
    }
  });
  return index;
}

/** How far some letters reach, before any stretching. */
function advance({ glyphs, size, charSpacing, wordSpacing }: Shown, em: number) {
  let x = 0;
  for (const g of glyphs) {
    if (typeof g === 'number') x -= (g / 1000) * size;
    else if (g) x += g.width * em * size + charSpacing + (g.isSpace ? wordSpacing : 0);
  }
  return x;
}

const loaded = (page: PDFPageProxy, id: string) =>
  Promise.race([new Promise<Font | null>((resolve) => void page.commonObjs.get(id, resolve)), new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))]);

/** The page's fonts, by the names its instructions use. */
async function fontsOf(page: PDFPageProxy, { fnArray, argsArray }: Steps, ops: Ops) {
  const ids = new Set<string>();
  fnArray.forEach((fn, i) => {
    const args = argsArray[i] as never[];
    if (fn === ops.setFont) ids.add(args[0]!);
    if (fn === ops.setGState) for (const [key, value] of (args[0] ?? []) as [string, [string, number]][]) if (key === 'Font') ids.add(value[0]);
  });
  return new Map(await Promise.all([...ids].map(async (id) => [id, await loaded(page, id)] as const)));
}

export async function readRuns(page: PDFPageProxy, ops: Ops): Promise<PageRuns> {
  const list = await page.getOperatorList();
  const known = await fontsOf(page, list, ops);
  const fonts: PageRuns['fonts'] = {};
  const runs: TextRun[] = [];
  let last: { run: TextRun; end: { x: number; y: number } } | null = null;

  const shows = follow(list, ops, page.getViewport({ scale: 1 }).transform as Matrix, (id) => known.get(id) ?? null, (s) => {
    const font = known.get(s.font);
    const em = font?.fontMatrix?.[0] || 0.001;
    const along = advance(s, em);
    const m = times(s.at, [s.stretch, 0, 0, 1, 0, s.rise]);
    // A page can slant its letters to make them italic. That isn't part of their height.
    const wide = Math.hypot(m[0], m[1]) || 1;
    const tall = Math.abs(m[0] * m[3] - m[1] * m[2]) / wide;
    const slant = (m[2] * m[0] + m[3] * m[1]) / wide / (tall || 1);
    const size = Math.abs(s.size) * tall;
    const upright = m[0] * m[3] - m[1] * m[2] < 0 && s.size > 0; // y points down on the page, so this isn't mirrored
    if (!font || font.vertical || !size || !upright || s.mode === 3 || s.mode === 7) {
      if (s.glyphs.some((g) => g && typeof g === 'object' && g.unicode.trim())) last = null;
      return along;
    }
    const letters = (fonts[s.font] ??= {});
    let text = '';
    for (const g of s.glyphs) {
      if (typeof g === 'number') {
        // Some files move along instead of using a space.
        if (g < -180 && text && !text.endsWith(' ')) text += ' ';
        continue;
      }
      if (!g) continue;
      const char = g.unicode === '\u00a0' ? ' ' : g.unicode;
      text += char;
      if (!font.isType3Font && !g.accent && g.isInFont !== false && char) letters[char] ??= [g.originalCharCode, g.width * em, g.fontChar];
    }
    const scale = wide;
    const angle = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
    const width = along * scale;
    const [cos, sin] = [m[0] / scale, m[1] / scale];
    const show: Show = [s.index, (along / s.size) * 1000];
    const color = s.color ?? '#000000';
    if (last) {
      const { run, end } = last;
      const [dx, dy] = [m[4] - end.x, m[5] - end.y];
      const gap = dx * cos + dy * sin;
      const drop = Math.abs(dy * cos - dx * sin);
      const same = run.font === s.font && Math.abs(run.size - size) < size * 0.02 && Math.abs(run.stretch * tall - scale) < scale * 0.02 && Math.abs(run.slant - slant) < 0.02 && run.color === color && Math.abs(run.angle - angle) < 0.5;
      if (same && drop < size * 0.1 && gap > -size * 0.3 && gap < size * 0.8) {
        if (gap > size * 0.18 && !run.text.endsWith(' ') && !text.startsWith(' ')) run.text += ' ';
        run.text += text;
        run.width += gap + width;
        run.shows.push(show);
        last.end = { x: m[4] + width * cos, y: m[5] + width * sin };
        return along;
      }
    }
    if (!text.trim()) return along; // only spaces, which start nothing
    const raw = (font.name ?? '').replace(/^[A-Z]{6}\+/, '');
    const run: TextRun = {
      text, x: m[4], y: m[5], width, size, angle: Math.round(angle * 10) / 10, color,
      bold: !!font.bold || /bold|black|heavy/i.test(raw), italic: !!font.italic || /italic|oblique/i.test(raw),
      face: font.isMonospace || /mono|courier|consol/i.test(raw) ? 'mono' : font.isSerifFont || /times|serif|roman|georgia|garamond|cambria|minion/i.test(raw.replace(/sans-?serif/i, '')) ? 'serif' : 'sans',
      shows: [show], font: s.font, track: s.charSpacing / s.size, space: 0, stretch: scale / tall, slant: Math.round(slant * 1000) / 1000,
    };
    runs.push(run);
    last = { run, end: { x: m[4] + width * cos, y: m[5] + width * sin } };
    return along;
  });
  // Many files leave a gap instead of writing a space.
  for (const letters of Object.values(fonts)) letters[' '] ??= [NO_CODE, 0.25, ''];
  for (const run of runs) {
    const letters = fonts[run.font]!;
    // Text that begins with spaces starts where its first letter does.
    const lead = run.text.length - run.text.trimStart().length;
    const one = letters[' ']![1] * run.stretch * run.size;
    const by = lead * one;
    const turn = (run.angle * Math.PI) / 180;
    run.x += by * Math.cos(turn);
    run.y += by * Math.sin(turn);
    run.width -= (run.text.length - run.text.trim().length) * one;
    run.text = run.text.trim();
    // Justified text has wider gaps, so spread what's over between the spaces. Kerning pulls letters together.
    const over = run.width / run.size / run.stretch - [...run.text].reduce((sum, c) => sum + (letters[c]?.[1] ?? NaN) + run.track, 0);
    const spaces = run.text.split(' ').length - 1;
    if (!Number.isFinite(over)) continue;
    if (spaces && over > 0) run.space = Math.min(1, over / spaces);
    else run.track += Math.min(0.1, Math.max(-0.1, over / run.text.length));
  }
  fixHindi(runs);
  return { runs, shows, fonts };
}

/** The font file behind one of the page's "show text" instructions, to draw with on screen. */
export async function fontFor(page: PDFPageProxy, ops: Ops, index: number): Promise<Uint8Array | null> {
  const list = await page.getOperatorList();
  const known = await fontsOf(page, list, ops);
  let found: Uint8Array | null = null;
  follow(list, ops, START, (id) => known.get(id) ?? null, (s) => {
    if (s.index === index) found = known.get(s.font)?.data ?? null;
    return 0;
  });
  return found;
}

/** For drawing the page with some of its text left out, while what follows stays where it was. */
export function leaveOut(shows: Show[], ops: Ops) {
  const gone = new Map(shows);
  let [index, inside, next] = [0, 0, 0];
  let put: (() => void) | null = null;
  const restore = () => {
    put?.();
    put = null;
  };
  /** pdf.js asks before each step, in order, while the page may still be arriving. */
  const filter = (step: number, { fnArray, argsArray }: Steps) => {
    restore();
    if (step < next) return true; // asked again after waiting for a font or picture
    next = step + 1;
    const fn = fnArray[step];
    if (fn === ops.paintFormXObjectBegin || fn === ops.beginAnnotation) inside++;
    else if (fn === ops.paintFormXObjectEnd || fn === ops.endAnnotation) inside--;
    else if (fn === ops.showText && !inside) {
      const along = gone.get(index++);
      if (along !== undefined) {
        const was = argsArray[step];
        argsArray[step] = [[-along]];
        put = () => (argsArray[step] = was);
      }
    }
    return true;
  };
  return { filter, restore };
}
