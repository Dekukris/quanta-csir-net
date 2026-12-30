import { degrees, PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { layOut, pageAt, pageInView, turnSpot, unturn } from '../../src/components/view/layout';
import { choosePages, describePages, planSheets } from '../../src/components/view/printPlan';
import { sheetsToPdf } from '../../src/components/view/printPdf';
import { find, foldQuery, searchable } from '../../src/lib/pdfSearch';
import { readPageText } from '../../src/lib/processors/pageText';
import { openPdf } from '../../src/lib/processors/pdfToImages';
import { bytesOf, fixture, renderEnv } from './helpers';

const line = (text: string, ends = false) => ({ text, ends });
const search = (pieces: ReturnType<typeof line>[], query: string) => find(searchable(pieces), foldQuery(query))
  .map((parts) => parts.map((p) => pieces[p.piece]!.text.slice(p.start, p.end)));

describe('searching', () => {
  it('ignores case, accents, curly quotes and extra spaces', () => {
    expect(search([line('The Café isn’t   far. CAFE!')], ' cafe ')).toEqual([['Café'], ['CAFE']]);
    expect(search([line('The Café isn’t   far')], "isn't far")).toEqual([['isn’t   far']]);
  });
  it('finds words split over pieces and lines, and inside ligatures', () => {
    expect(search([line('quar'), line('terly', true), line('report')], 'quarterly report')).toEqual([['quar', 'terly', 'report']]);
    expect(search([line('di\ufb03cult o\ufb03ce')], 'office')).toEqual([['o\ufb03ce']]);
  });
  it('keeps Hindi signs apart, so different words don’t match', () => {
    expect(search([line('हिंदी और हदी')], 'हिंदी')).toEqual([['हिंदी']]);
    expect(search([line('हिंदी')], 'हदी')).toEqual([]);
  });
  it('finds nothing for nothing', () => {
    expect(search([line('text')], '  ')).toEqual([]);
    expect(search([], 'a')).toEqual([]);
  });
});

describe('reading a page', () => {
  const make = async (turn = 0) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 200]);
    page.drawText('Hello', { x: 100, y: 100, size: 20, font: await doc.embedFont(StandardFonts.Helvetica) });
    page.setRotation(degrees(turn));
    doc.addPage();
    const link = (rect: number[], more: object) => doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, ...more } as never));
    page.node.set(PDFName.of('Annots'), doc.context.obj([
      link([100, 100, 200, 120], { A: { S: 'URI', URI: PDFString.of('https://example.com/a') } }),
      link([0, 0, 10, 10], { Dest: [1, PDFName.of('Fit')] }),
      link([0, 0, 10, 10], { A: { S: 'URI', URI: PDFString.of('javascript:alert(1)') } }),
    ]));
    const pdf = await openPdf(new File([(await doc.save()) as Uint8Array<ArrayBuffer>], 'a.pdf'), renderEnv);
    return readPageText(await pdf.getPage(1), pdf);
  };
  it('gives words their place on the page, and only safe links', async () => {
    const { pieces, links } = await make();
    expect(pieces[0]).toMatchObject({ text: 'Hello', angle: 0 });
    expect(pieces[0]!.x).toBeCloseTo(0.25);
    expect(pieces[0]!.size).toBeCloseTo(0.05);
    expect(pieces[0]!.y).toBeGreaterThan(0.4);
    expect(pieces[0]!.y).toBeLessThan(0.45);
    expect(links.map((l) => l.to)).toEqual(['https://example.com/a', 1]);
    expect(links[0]).toMatchObject({ x: 0.25, y: 0.4, width: 0.25 });
  });
  it('follows a turned page', async () => {
    const { pieces, links } = await make(90);
    expect(pieces[0]!.angle).toBeCloseTo(Math.PI / 2);
    // Turned right, the page is 200 wide and 400 tall, and the bottom left corner is at the top left.
    expect(pieces[0]!.y).toBeCloseTo(0.25);
    expect(links[0]).toMatchObject({ x: 0.5, y: 0.25, height: 0.25 });
  });
  it('opens a locked file with its password only', async () => {
    await expect(openPdf(fixture('locked.pdf'), renderEnv)).rejects.toMatchObject({ code: 'locked' });
    await expect(openPdf(fixture('locked.pdf'), renderEnv, 'nope')).rejects.toMatchObject({ code: 'locked' });
    expect((await openPdf(fixture('locked.pdf'), renderEnv, 'crayon')).numPages).toBe(2);
  });
});

it('lays pages out in a column and finds the one at a height', () => {
  const layout = layOut([{ width: 100, height: 200 }, { width: 200, height: 100 }], 416, 1);
  expect(layout).toMatchObject({ width: 416, left: 0, tops: [0, 842], heights: [832, 208] });
  expect([0, 700, 841, 842, 9999].map((y) => pageAt(layout, y))).toEqual([0, 0, 0, 1, 1]);
  expect([[0, 600], [700, 1050], [842, 1050]].map(([from, to]) => pageInView(layout, from!, to!))).toEqual([0, 1, 1]);
  // Zoomed in, a layout is the same one stretched, so nothing jumps when the fingers lift.
  const twice = layOut([{ width: 100, height: 200 }, { width: 200, height: 100 }], 800, 2);
  const once = layOut([{ width: 100, height: 200 }, { width: 200, height: 100 }], 800, 1);
  expect(twice.tops).toEqual(once.tops.map((t) => t * 2));
  expect(turnSpot({ x: 0.1, y: 0.2 }, 90)).toEqual({ x: 0.8, y: 0.1 });
  const part = unturn({ x: 0, y: 0, w: 0.25, h: 0.5 }, 90);
  expect(part).toEqual({ x: 0, y: 0.75, w: 0.5, h: 0.25 });
});

describe('printing', () => {
  const tall = { width: 595, height: 842 };
  const wide = { width: 842, height: 595 };
  it('chooses pages, and writes them back', () => {
    expect(choosePages('odd', 5, 0, '')).toEqual([0, 2, 4]);
    expect(choosePages('even', 5, 0, '')).toEqual([1, 3]);
    expect(choosePages('this', 5, 3, '')).toEqual([3]);
    expect(choosePages('some', 5, 0, '4-3, 1')).toEqual([3, 2, 0]);
    expect(choosePages('some', 5, 0, ' ')).toEqual([]);
    expect(() => choosePages('some', 5, 0, '9')).toThrow('no page 9');
    expect(describePages([4, 0, 1, 2, 2])).toBe('1-3, 5');
    expect(describePages([])).toBe('');
  });
  it('lays the paper the way that fits, and turns odd ones out', () => {
    expect(planSheets([0, 1], [tall, wide], 1, 'auto', false)).toEqual({ landscape: false, columns: 1, rows: 1, sheets: [[{ index: 0, turned: false }], [{ index: 1, turned: true }]] });
    expect(planSheets([0, 1], [tall, wide], 1, 'landscape', false).sheets.flat().some((p) => p.turned)).toBe(false);
    expect(planSheets([0, 1, 2], [tall, tall, tall], 2, 'auto', true)).toMatchObject({ landscape: true, columns: 2, rows: 1, sheets: [[{ index: 2 }], [{ index: 0 }, { index: 1 }]] });
    expect(planSheets([0], [tall], 6, 'portrait', false)).toMatchObject({ landscape: false, columns: 2, rows: 3 });
  });
  it('makes a PDF file with every picture inside its part of the sheet', async () => {
    const sizes = [tall, wide, tall];
    const make = async (perSheet: 1 | 4, orientation: 'auto' | 'portrait', paper: string) => {
      const file = await sheetsToPdf({ plan: planSheets([0, 1, 2], sizes, perSheet, orientation, false), sizes, paper, auto: orientation === 'auto', margin: 12, gap: 5, actual: false, picture: async () => bytesOf('photo.jpg') });
      const doc = await renderEnv.open(new Uint8Array(await file.arrayBuffer()));
      const out = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const { argsArray, fnArray } = await page.getOperatorList();
        const [, , w, h] = page.view;
        // Follow where each picture's corners end up.
        let at = [1, 0, 0, 1, 0, 0];
        const stack: number[][] = [];
        const boxes: number[][] = [];
        fnArray.forEach((fn, i) => {
          if (fn === OPS.save) stack.push(at);
          else if (fn === OPS.restore) at = stack.pop()!;
          else if (fn === OPS.transform) {
            const [a, b, c, d, e, f] = argsArray[i] as number[] as [number, number, number, number, number, number];
            const [A, B, C, D, E, F] = at as [number, number, number, number, number, number];
            at = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
          } else if (fn === OPS.paintImageXObject) {
            const [a, b, c, d, e, f] = at as [number, number, number, number, number, number];
            const xs = [e, e + a, e + c, e + a + c];
            const ys = [f, f + b, f + d, f + b + d];
            boxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round));
          }
        });
        out.push({ size: [Math.round(w!), Math.round(h!)], boxes });
      }
      return out;
    };
    const [first, second] = await make(1, 'auto', 'A4');
    expect(first).toEqual({ size: [595, 842], boxes: [[34, 48, 561, 794]] });
    expect(second).toEqual({ size: [595, 842], boxes: [[34, 48, 561, 794]] }); // turned to fill the same sheet
    expect((await make(1, 'auto', '')).map((p) => p.size)).toEqual([[595, 842], [842, 595], [595, 842]]);
    const [four] = await make(4, 'portrait', 'letter');
    expect(four!.size).toEqual([612, 792]);
    const [a, b, c] = four!.boxes as [number[], number[], number[]];
    expect(a[2]).toBeLessThan(b[0]!); // left, right
    expect(a[1]).toBeGreaterThan(c[3]!); // above, below
  });
});
