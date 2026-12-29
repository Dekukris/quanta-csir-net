import { degrees, PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { layOut, pageAt } from '../../src/components/view/layout';
import { find, foldQuery, searchable } from '../../src/lib/pdfSearch';
import { readPageText } from '../../src/lib/processors/pageText';
import { openPdf } from '../../src/lib/processors/pdfToImages';
import { fixture, renderEnv } from './helpers';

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
  expect(layout).toMatchObject({ width: 400, left: 8, tops: [12, 824], heights: [800, 200] });
  expect([0, 700, 823, 824, 9999].map((y) => pageAt(layout, y))).toEqual([0, 0, 0, 1, 1]);
});
