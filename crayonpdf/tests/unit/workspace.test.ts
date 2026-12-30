import { describe, expect, it, vi } from 'vitest';
import { KEEP_DOC_DAYS, KEEP_DOCS, planTidy } from '../../src/lib/desk';
import { freeSpot, newPages, outline, rubOut, shownSize, renumber, stampPages, turnTransform, type Item, type Turn } from '../../src/lib/edit';
import type { TextPiece } from '../../src/lib/processors/pageText';
import { between, linesOf } from '../../src/lib/words';

vi.hoisted(() => vi.stubGlobal('document', { documentElement: { dataset: {} } })); // the store reads the theme from it

const day = 86_400_000;
describe('open files', () => {
  const doc = (id: string, usedAt: number, size = 10) => ({ id, usedAt, size });
  it('keeps the newest, up to a number, an age and a total size', () => {
    const now = 100 * day;
    const many = Array.from({ length: KEEP_DOCS + 2 }, (_, i) => doc(`d${i}`, now - i));
    expect(planTidy(many, now)).toEqual([`d${KEEP_DOCS}`, `d${KEEP_DOCS + 1}`]);
    expect(planTidy([doc('new', now), doc('old', now - (KEEP_DOC_DAYS + 1) * day)], now)).toEqual(['old']);
    expect(planTidy([doc('big', now, 5e8), doc('next', now - 1)], now)).toEqual(['next']); // the one just opened always stays
  });
});

describe('marking words', () => {
  const measure = (text: string) => text.length;
  const piece = (text: string, x: number, y: number, ends = false, angle = 0): TextPiece => ({ text, x: x / 100, y: y / 200, width: text.length / 100, size: 0.05, angle, ends });
  const lines = linesOf([piece('one two ', 10, 20), piece('thr', 18, 20), piece('ee', 21, 20, true), piece('four five', 10, 40, true), piece('sideways', 50, 90, true, 1.57)], { width: 100, height: 200 }, measure);
  it('joins words that are split into pieces, and leaves turned text out', () => {
    expect(lines.map((l) => l.words.map((w) => [Math.round(w.from), Math.round(w.to)]))).toEqual([[[10, 13], [14, 17], [18, 23]], [[10, 14], [15, 19]]]);
  });
  it('takes whole words, across lines, in either direction', () => {
    const spots = (ax: number, ay: number, bx: number, by: number) => between(lines, { x: ax, y: ay }, { x: bx, y: by })?.map((s) => [Math.round(s.x), Math.round(s.x + s.w)]);
    expect(spots(15, 22, 15, 22)).toEqual([[14, 17]]);
    expect(spots(12, 22, 16, 22)).toEqual([[10, 17]]);
    expect(spots(15, 22, 12, 42)).toEqual([[14, 23], [10, 14]]);
    expect(spots(12, 42, 15, 22)).toEqual([[14, 23], [10, 14]]);
    expect(spots(60, 150, 90, 160)).toBeUndefined();
  });
});

describe('the eraser', () => {
  const box = { x: 100, y: 100, w: 50, h: 50, angle: 0 as const };
  const ink: Item = { id: 'i', ...box, kind: 'ink', color: '#000000', width: 2, strokes: [[{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 1, y: 0 }], [{ x: 0, y: 1 }, { x: 0.5, y: 1 }, { x: 1, y: 1 }]] };
  it('takes one stroke, then the drawing once none are left', () => {
    const [left] = rubOut([ink], { x: 125, y: 101 }, 4);
    expect(left).toMatchObject({ kind: 'ink', strokes: [ink.kind === 'ink' && ink.strokes[1]] });
    expect(rubOut([left!], { x: 125, y: 149 }, 4)).toEqual([]);
  });
  it('takes an empty box by its edge only, and never text', () => {
    const shape: Item = { id: 'b', ...box, kind: 'box', color: '#000000', width: 2, fill: false };
    const all = [shape, { ...shape, id: 't', kind: 'text', text: 'Hi', lines: ['Hi'], size: 12 } as Item];
    expect(rubOut(all, { x: 125, y: 125 }, 4)).toBe(all);
    expect(rubOut(all, { x: 100, y: 125 }, 4).map((i) => i.id)).toEqual(['t']);
  });
});

it.each([0, 90, 180, 270] as Turn[])('page numbers sit at the bottom, upright, on a page turned by %i', (turn) => {
  const size = { width: 300, height: 400 };
  const pages = newPages(1).map((p) => ({ ...p, turn }));
  const [{ items: [item] }] = stampPages(pages, [size], (i) => ({ text: `${i + 1}`, size: 10, color: '#000000', at: 'bottom', stamp: 'number' }), () => 18) as unknown as [{ items: [Item] }];
  expect((item.angle + turn) % 360).toBe(0);
  // Follow the item's corner through the same transform the screen uses.
  const [, dx = 0, dy = 0] = (/translate\((\S+) (\S+)\)/.exec(turnTransform(turn, size)) ?? []).map(Number);
  const [x, y] = { 0: [item.x, item.y], 90: [-item.y, item.x], 180: [-item.x, -item.y], 270: [item.y, -item.x] }[turn] as [number, number];
  const shown = shownSize(turn, size);
  expect(x + dx + item.w / 2).toBeCloseTo(shown.width / 2);
  expect(y + dy + item.h).toBeCloseTo(shown.height - 18);
  expect(outline(item)).toEqual([]);
});

it('page numbers are replaced, not doubled, and follow when pages move or go', () => {
  const sizes = [0, 1, 2].map(() => ({ width: 300, height: 400 }));
  const number = (pages: ReturnType<typeof newPages>) => stampPages(pages, sizes, (i) => ({ text: `${i + 1} / ${pages.length}`, size: 10, color: '#000000', at: 'bottom', stamp: 'number' }), () => 18);
  const texts = (pages: ReturnType<typeof newPages>) => pages.map((p) => p.items.map((i) => i.kind === 'text' && i.lines[0]));
  const [a, b, c] = number(number(newPages(3)));
  expect(texts(renumber([c!, a!, b!]))).toEqual([['1 / 3'], ['2 / 3'], ['3 / 3']]);
  expect(texts(renumber([b!, c!]))).toEqual([['1 / 2'], ['2 / 2']]);
  expect(renumber([a!, b!, c!])[1]).toBe(b);
  const own = { ...a!, items: a!.items.map((i) => ({ ...i, text: 'Cover', lines: ['Cover'] }) as Item) };
  expect(texts(renumber([b!, own]))).toEqual([['1 / 2'], ['Cover']]);
});

it('something new doesn’t land on what’s there', () => {
  const size = { width: 300, height: 400 };
  const box = { x: 100, y: 170, w: 100, h: 60, angle: 0 as const };
  const there: Item = { id: 'a', ...box, kind: 'image', src: '' };
  expect(freeSpot([], box, size)).toEqual(box);
  const next = freeSpot([there], box, size);
  expect(next.x).toBe(100);
  expect(Math.abs(next.y - 170)).toBeGreaterThanOrEqual(60);
});
