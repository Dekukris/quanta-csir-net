import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { degrees, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { boxAround, moveBox, turnItem, zoomItem, newPages, outline, resizeItem, rotate, shownSize, wrapText, type EditPage, type Item, type Size, type Turn } from '../../src/lib/edit';
import { editPdf } from '../../src/lib/processors/edit';
import { clearPaper } from '../../src/lib/signature';
import type { Quality } from '../../src/lib/types';
import { codec, fixture, nameColor, pageTexts, renderEnv } from './helpers';

const TURNS: Turn[] = [0, 90, 180, 270];
const noop = () => {};
const drawText = vi.fn(async () => new Uint8Array(createCanvas(40, 20).toBuffer('image/png')));
const edit = (file: File, pages: EditPage[], quality: Quality = 'original') => editPdf({ file, pages, quality }, noop, codec, drawText);
const base = { id: 'a', x: 40, y: 60, w: 50, h: 30, angle: 0 as Turn };
const box = (change = {}): Item => ({ ...base, kind: 'box', color: '#e02020', width: 2, fill: true, ...change });
const text = (lines: string[], change = {}): Item => ({ ...base, kind: 'text', text: lines.join('\n'), lines, size: 20, color: '#171a29', ...change });
const on = (count: number, page: number, items: Item[]) => newPages(count).map((p) => (p.src === page ? { ...p, items } : p));

/** Colours on a page as a viewer shows it, at points measured from its top left. */
async function look(blob: Blob, index: number, points: [number, number][]) {
  const doc = await renderEnv.open(new Uint8Array(await blob.arrayBuffer()));
  const page = await doc.getPage(index + 1);
  const viewport = page.getViewport({ scale: 2 });
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: '#ffffff' }).promise;
  const ctx = (canvas as Canvas).getContext('2d');
  const colors = points.map(([x, y]) => nameColor(ctx.getImageData(Math.round(x * 2), Math.round(y * 2), 1, 1).data));
  await doc.loadingTask.destroy();
  return { colors, width: viewport.width / 2, height: viewport.height / 2 };
}
/** Where a point of the unturned page is shown after turning. */
const shown = ([x, y]: [number, number], turn: Turn, { width: w, height: h }: Size): [number, number] =>
  ({ 0: [x, y], 90: [h - y, x], 180: [w - x, h - y], 270: [y, w - x] })[turn] as [number, number];

describe('editing a PDF', () => {
  it.each(TURNS)('puts things where they were drawn on a page stored at %i degrees, cropped and scaled', async (own) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 500]);
    page.setCropBox(30, 20, 300, 400);
    page.setRotation(degrees(own));
    page.node.set(PDFName.of('UserUnit'), doc.context.obj(2));
    const file = new File([(await doc.save()) as BlobPart], 'odd.pdf');
    const size = shownSize(own, { width: 600, height: 800 });
    for (const turn of TURNS) {
      const { outputs } = await edit(file, [{ id: 'p', src: 0, turn, items: [box(), box({ x: 300, y: 200, angle: 90, color: '#2040e0' })] }]);
      const inside: [number, number][] = [[42, 62], [88, 88], [298, 202], [272, 248]];
      const outside: [number, number][] = [[37, 62], [93, 88], [303, 202], [267, 248]];
      const result = await look(outputs[0]!.blob, 0, [...inside, ...outside].map((p) => shown(p, turn, size)));
      expect(result.colors).toEqual(['red', 'red', 'blue', 'blue', 'white', 'white', 'white', 'white']);
      expect(result).toMatchObject(shownSize(turn, size));
    }
  });

  it('text stays real text, line by line', async () => {
    const { outputs, notes } = await edit(fixture('report.pdf'), on(5, 1, [text(['Paid in full', '₹? No: €5'].map((l) => l.replace('₹?', 'Hm')))]));
    expect((await pageTexts(outputs[0]!.blob))[1]).toBe('REPORT-PAGE-2Paid in fullHm No: €5');
    expect(notes).toEqual([]);
    expect(drawText).not.toHaveBeenCalled();
  });

  it('text in other alphabets becomes a picture, and says so', async () => {
    const { notes } = await edit(fixture('report.pdf'), on(5, 0, [text(['नमस्ते'])]));
    expect(drawText).toHaveBeenCalledOnce();
    expect(notes[0]).toContain('saved as a picture');
  });

  it('highlights let the words show through', async () => {
    const made = await PDFDocument.create();
    made.addPage([200, 200]).drawRectangle({ x: 0, y: 0, width: 200, height: 100 }); // black, bottom half
    const file = new File([(await made.save()) as BlobPart], 'half.pdf');
    const { outputs } = await edit(file, on(1, 0, [box({ kind: 'highlight', color: '#ffe14d', x: 50, y: 50, w: 100, h: 100 })]));
    expect((await look(outputs[0]!.blob, 0, [[100, 75], [100, 125]])).colors).toEqual(['yellow', 'other']);
  });

  it('draws every kind of item without breaking the page', async () => {
    const png = `data:image/png;base64,${Buffer.from(createCanvas(4, 4).toBuffer('image/png')).toString('base64')}`;
    const stroke = Array.from({ length: 2000 }, (_, i) => ({ x: i / 2000, y: (Math.sin(i / 50) + 1) / 2 }));
    const items: Item[] = [
      box({ fill: false }), box({ kind: 'oval' }),
      { ...base, kind: 'line', color: '#d02a1e', width: 3, arrow: true, from: { x: 1, y: 0 }, to: { x: 0, y: 1 } },
      { ...base, kind: 'line', color: '#d02a1e', width: 3, arrow: true, w: 0, h: 0, from: { x: 0, y: 0 }, to: { x: 0, y: 0 } },
      { ...base, kind: 'ink', color: '#d02a1e', width: 3, strokes: [stroke, [{ x: 0.5, y: 0.5 }]] },
      { ...base, kind: 'image', src: png },
      text(['Last']),
    ];
    const { outputs } = await edit(fixture('letter.pdf'), on(2, 1, items));
    expect((await pageTexts(outputs[0]!.blob))[1]).toBe('LETTER-PAGE-2Last');
  });

  it('reorders in place, keeping links, title and bookmarks', async () => {
    const source = await PDFDocument.load(await fixture('report.pdf').arrayBuffer());
    source.setTitle('Yearly report');
    source.catalog.set(PDFName.of('Outlines'), source.context.register(source.context.obj({ Type: 'Outlines', Count: 0 })));
    const file = new File([(await source.save()) as BlobPart], 'titled.pdf');
    const { outputs, notes } = await edit(file, [4, 0, 1, 2, 3].map((i) => newPages(5)[i]!));
    expect((await pageTexts(outputs[0]!.blob)).map((t) => t.at(-1))).toEqual(['5', '1', '2', '3', '4']);
    const result = await PDFDocument.load(await outputs[0]!.blob.arrayBuffer());
    expect(result.getTitle()).toBe('Yearly report');
    expect(result.catalog.has(PDFName.of('Outlines'))).toBe(true);
    expect(result.getPage(1).node.Annots()!.size()).toBe(4);
    expect(notes).toEqual([]);
  });

  it('keeps what pages inherit from a group they leave', async () => {
    const source = await PDFDocument.create();
    const font = await source.embedFont(StandardFonts.Helvetica);
    ['One', 'Two'].forEach((t) => source.addPage([300, 200]).drawText(t, { x: 20, y: 100, font }));
    await source.flush();
    const root = source.catalog.Pages();
    const [first, second] = source.getPages();
    // Page two sits in a subgroup that holds its size and fonts.
    const group = source.context.obj({ Type: 'Pages', Count: 1, Kids: [second!.ref], Parent: source.catalog.get(PDFName.of('Pages'))!, Rotate: 90 });
    for (const key of ['MediaBox', 'Resources'].map((k) => PDFName.of(k))) {
      group.set(key, second!.node.get(key)!);
      second!.node.delete(key);
    }
    const ref = source.context.register(group);
    second!.node.set(PDFName.of('Parent'), ref);
    root.set(PDFName.of('Kids'), source.context.obj([first!.ref, ref]));
    const file = new File([(await source.save()) as BlobPart], 'nested.pdf');
    const { outputs } = await edit(file, [newPages(2)[1]!, newPages(2)[0]!]);
    expect(await pageTexts(outputs[0]!.blob)).toEqual(['Two', 'One']);
    expect(await look(outputs[0]!.blob, 0, [])).toMatchObject({ width: 200, height: 300 });
  });

  it('leaves nothing of a removed page in the file', async () => {
    const { outputs } = await edit(fixture('report.pdf'), newPages(5).filter((p) => p.src !== 2));
    expect((await pageTexts(outputs[0]!.blob)).map((t) => t.at(-1))).toEqual(['1', '2', '4', '5']);
    const doc = await PDFDocument.load(await outputs[0]!.blob.arrayBuffer());
    const pages = doc.context.enumerateIndirectObjects().filter(([, o]) => 'get' in o && (o as { get(k: PDFName): unknown }).get(PDFName.of('Type')) === PDFName.of('Page'));
    expect(pages).toHaveLength(4);
    await expect(edit(fixture('report.pdf'), [])).rejects.toMatchObject({ code: 'empty' });
  });

  it('a form stays fillable unless something is drawn on its page', async () => {
    const fields = async (blob: Blob) => (await PDFDocument.load(await blob.arrayBuffer())).getForm().getFields().length;
    const turnedOnly = await edit(fixture('form.pdf'), [{ id: 'p', src: 0, turn: 90, items: [] }]);
    expect([await fields(turnedOnly.outputs[0]!.blob), turnedOnly.notes]).toEqual([1, []]);
    const drawn = await edit(fixture('form.pdf'), on(1, 0, [text(['Signed'])]));
    expect(await fields(drawn.outputs[0]!.blob)).toBe(0);
    expect(drawn.notes[0]).toContain('fillable fields');
    expect((await pageTexts(drawn.outputs[0]!.blob))[0]).toContain('Signed');
  });

  it('lower picture quality makes a smaller file', async () => {
    const [low, original] = await Promise.all((['low', 'original'] as const).map((q) => edit(fixture('photos.pdf'), on(3, 0, [text(['Hi'])]).slice(0, 3), q)));
    expect(low!.outputs[0]!.blob.size).toBeLessThan(original!.outputs[0]!.blob.size / 2);
  });

  it('explains a locked file', async () => {
    await expect(edit(fixture('locked.pdf'), newPages(2))).rejects.toMatchObject({ code: 'locked', hint: expect.stringContaining('Unlock PDF') });
  });
});

describe('placing things', () => {
  const page = { width: 200, height: 300 };

  it.each(TURNS)('a drag on a page turned by %i makes an upright box over the same spot', (turn) => {
    const { inside, ...made } = boxAround([{ x: 50, y: 60 }, { x: 90, y: 160 }], turn);
    expect((made.angle + turn) % 360).toBe(0);
    const far = rotate({ x: made.w, y: made.h }, made.angle);
    expect([made.x, made.x + far.x].sort((a, b) => a - b)).toEqual([50, 90]);
    expect([made.y, made.y + far.y].sort((a, b) => a - b)).toEqual([60, 160]);
    expect(inside.flatMap((p) => [p.x, p.y]).every((v) => v === 0 || v === 1)).toBe(true);
  });

  it('nothing can be lost off the edge or shrunk away', () => {
    const moved = moveBox(box(), { x: 9999, y: -9999 }, page);
    expect([moved.x + moved.w / 2, moved.y + moved.h / 2]).toEqual([200, 0]);
    expect(resizeItem(box(), { x: -999, y: -999 })).toMatchObject({ w: 10, h: 10 });
    const ink: Item = { ...base, kind: 'ink', color: '#000000', width: 1, strokes: [] };
    const small = resizeItem(ink, { x: -999, y: 0 });
    expect([small.w, small.h]).toEqual([10, 6]); // same shape
  });

  it('a turned box is resized along its own sides', () => {
    expect(resizeItem(box({ angle: 90 }), { x: -10, y: 20 })).toMatchObject({ w: 70, h: 40 });
  });

  it.each([0, 30, 90, 200])('at %i°, the corner across from the one being dragged stays put, and turning or zooming keeps the middle', (angle) => {
    const picture: Item = { ...base, angle, kind: 'image', src: '' };
    const at = (i: Item, x: number, y: number) => {
      const p = rotate({ x: x * i.w, y: y * i.h }, i.angle);
      return [i.x + p.x, i.y + p.y];
    };
    const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6));
    for (const item of [picture, box({ angle })]) {
      for (const corner of [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }]) {
        const out = rotate({ x: corner.x ? 20 : -20, y: corner.y ? 12 : -12 }, angle);
        const next = resizeItem(item, out, corner);
        expect(next.w).toBeCloseTo(70);
        expect(next.h).toBeCloseTo(42);
        near(at(next, 1 - corner.x, 1 - corner.y), at(item, 1 - corner.x, 1 - corner.y));
      }
      near(at(turnItem(item, angle + 75), 0.5, 0.5), at(item, 0.5, 0.5));
      const bigger = zoomItem(item, 2);
      expect(bigger.w / bigger.h).toBeCloseTo(5 / 3);
      near(at(bigger, 0.5, 0.5), at(item, 0.5, 0.5));
    }
  });

  it('wraps at spaces, splits long words, and keeps empty lines and whole letters', () => {
    const wrap = (t: string, width = 10) => wrapText(t, width, (s) => [...new Intl.Segmenter().segment(s)].length);
    expect(wrap('the quick brown fox')).toEqual(['the quick', 'brown fox']);
    expect(wrap('a\n\nb\n')).toEqual(['a', '', 'b', '']);
    expect(wrap('abcdefghijklmno xy')).toEqual(['abcdefghij', 'klmno xy']);
    expect(wrap('👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧', 2)).toEqual(['👨‍👩‍👧👨‍👩‍👧', '👨‍👩‍👧']);
    expect(wrap('')).toEqual(['']);
  });

  it('outlines contain only real numbers, even for nothing at all', () => {
    for (const strokes of [[], [[]], [[{ x: 0, y: 0 }]], [[{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]]]) {
      expect(outline({ ...base, w: 0, h: 0, kind: 'ink', color: '#000000', width: 1, strokes }).flat().every((v) => typeof v === 'string' || Number.isFinite(v))).toBe(true);
    }
  });
});

it('paper around a photographed signature becomes clear, and the ink stays', () => {
  const pixel = (v: number) => [v, v, v, 255];
  const data = new Uint8ClampedArray([...Array.from({ length: 50 }, (_, i) => pixel(195 + (i % 10))).flat(), ...pixel(30), ...pixel(240)]);
  clearPaper(data);
  const alpha = Array.from({ length: 52 }, (_, i) => data[i * 4 + 3]!);
  expect(Math.max(...alpha.slice(0, 50), alpha[51]!)).toBe(0);
  expect(alpha[50]).toBe(255);
});
