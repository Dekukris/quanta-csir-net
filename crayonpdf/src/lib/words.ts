import type { Size } from './edit';
import type { TextPiece } from './processors/pageText';
import type { Point } from './types';

interface Span {
  from: number;
  to: number;
}
/** A line of upright text on a page, in points. */
export interface Line {
  y: number;
  h: number;
  words: Span[];
}

/** Where the words are. Turned text is left out, so marking it falls back to a plain box. */
export function linesOf(pieces: TextPiece[], { width, height }: Size, measure: (text: string) => number): Line[] {
  const lines: Line[] = [];
  let line: Line | null = null;
  let joins = false; // the last piece ended in the middle of a word
  for (const p of pieces) {
    const [size, y] = [p.size * width, p.y * height];
    if (Math.abs(p.angle) > 0.05 || !size) {
      line = null;
      continue;
    }
    if (line && Math.abs(line.y - y) > Math.max(line.h, size) * 0.5) line = null;
    const natural = measure(p.text);
    const start = p.x * width;
    for (const match of p.text.matchAll(/\S+/g)) {
      const at = (end: number) => start + (natural ? measure(p.text.slice(0, end)) / natural : 0) * p.width * width;
      const word = { from: at(match.index), to: at(match.index + match[0].length) };
      if (!line) {
        line = { y, h: size, words: [] };
        lines.push(line);
      }
      const last = line.words.at(-1);
      if (last && joins && match.index === 0 && Math.abs(word.from - last.to) < size * 0.15) last.to = word.to;
      else line.words.push(word);
      line.h = Math.max(line.h, size);
      line.y = Math.min(line.y, y);
      joins = true;
    }
    if (/\s$/.test(p.text)) joins = false;
    if (p.ends) line = null;
  }
  return lines;
}

/** The stretches of text between two points, one for each line, the way selecting text works. Null if it didn't begin on text. */
export function between(lines: Line[], a: Point, b: Point): { x: number; y: number; w: number; h: number }[] | null {
  const first = lines.findIndex((l) => on(l, a));
  if (first < 0) return null;
  let last = lines.findIndex((l) => on(l, b));
  if (last < 0) {
    // Let go in a margin or between lines: take the nearest line on the way there.
    const away = (l: Line) => Math.abs(b.y - (l.y + l.h / 2)) + Math.max(0, l.words[0]!.from - b.x, b.x - l.words.at(-1)!.to) * 0.2;
    last = lines.reduce((best, l, i) => (away(l) < away(lines[best]!) ? i : best), first);
  }
  const forward = last > first || (last === first && b.x >= a.x);
  const [start, end] = forward ? [a, b] : [b, a];
  const [from, to] = [Math.min(first, last), Math.max(first, last)];
  return lines.slice(from, to + 1).flatMap(({ words, y, h }, i) => {
    const left = i === 0 ? start.x : -Infinity;
    const right = i === to - from ? end.x : Infinity;
    const taken = words.filter((w) => w.to >= left && w.from <= right);
    if (!taken.length) return [];
    return [{ x: taken[0]!.from, y: y - h * 0.08, w: taken.at(-1)!.to - taken[0]!.from, h: h * 1.18 }];
  });
}
const on = ({ y, h, words }: Line, p: Point) => p.y > y - h * 0.3 && p.y < y + h * 1.3 && p.x > words[0]!.from - h && p.x < words.at(-1)!.to + h;
