import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { splitPdf } from '../../src/lib/processors/split';
import { planSplit } from '../../src/lib/processors/splitPlan';
import { fixture, pageTexts } from './helpers';

const noop = () => {};
const p = (...n: number[]) => n.map((i) => `REPORT-PAGE-${i}`);

describe('splitPdf', () => {
  it('makes one file per range', async () => {
    const { outputs } = await splitPdf({ file: fixture('report.pdf'), mode: { kind: 'ranges', ranges: '1-2, 5, 4-3', combine: false } }, noop);
    expect(outputs.map((o) => o.name)).toEqual(['report-pages-1-2.pdf', 'report-pages-5.pdf', 'report-pages-4-3.pdf']);
    expect(await Promise.all(outputs.map((o) => pageTexts(o.blob)))).toEqual([p(1, 2), p(5), p(4, 3)]);
  });

  it('can put every range in one file', async () => {
    const { outputs } = await splitPdf({ file: fixture('report.pdf'), mode: { kind: 'ranges', ranges: '5, 1-2', combine: true } }, noop);
    expect(outputs.map((o) => o.name)).toEqual(['report-extract.pdf']);
    expect(await pageTexts(outputs[0]!.blob)).toEqual(p(5, 1, 2));
  });

  it('splits every N pages, with a shorter last file', async () => {
    const { outputs } = await splitPdf({ file: fixture('report.pdf'), mode: { kind: 'every', size: 2 } }, noop);
    expect(outputs.map((o) => o.name)).toEqual(['report-pages-1-2.pdf', 'report-pages-3-4.pdf', 'report-pages-5.pdf']);
    expect(await Promise.all(outputs.map((o) => pageTexts(o.blob)))).toEqual([p(1, 2), p(3, 4), p(5)]);
  });

  it('makes one file per page', async () => {
    const { outputs } = await splitPdf({ file: fixture('report.pdf'), mode: { kind: 'each' } }, noop);
    expect(await Promise.all(outputs.map((o) => pageTexts(o.blob)))).toEqual([p(1), p(2), p(3), p(4), p(5)]);
  });

  it('never hides unselected pages inside the output', async () => {
    // Page 1 links to every other page. A naive copy drags them all along.
    const { outputs } = await splitPdf({ file: fixture('report.pdf'), mode: { kind: 'ranges', ranges: '1-2', combine: false } }, noop);
    const doc = await PDFDocument.load(await outputs[0]!.blob.arrayBuffer());
    const pageObjects = doc.context
      .enumerateIndirectObjects()
      .filter(([, o]) => o instanceof PDFDict && o.get(PDFName.of('Type')) === PDFName.of('Page'));
    expect(pageObjects).toHaveLength(2);
    expect(doc.getPage(0).node.Annots()!.size()).toBe(1); // only the link to page 2 survives
  });

  it('gives repeated ranges different names', async () => {
    const { outputs } = await splitPdf({ file: fixture('report.pdf'), mode: { kind: 'ranges', ranges: '1, 1', combine: false } }, noop);
    expect(new Set(outputs.map((o) => o.name)).size).toBe(2);
  });

  it('explains a locked file', async () => {
    await expect(splitPdf({ file: fixture('locked.pdf'), mode: { kind: 'each' } }, noop)).rejects.toMatchObject({ code: 'locked' });
  });
});

describe('planSplit', () => {
  it('pads numbers so files sort correctly', () => {
    expect(planSplit({ kind: 'each' }, 120)[6]!.label).toBe('page-007');
  });
  it.each([0, -1, 1.5, NaN])('rejects %s pages per file', (size) => {
    expect(() => planSplit({ kind: 'every', size }, 10)).toThrow(/how many pages/);
  });
});
