import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it, vi } from 'vitest';
import { mergePdfs } from '../../src/lib/processors/merge';
import { fixture, pageTexts } from './helpers';

const noop = () => {};
const all = (name: string) => ({ file: fixture(name), skip: [] as number[] });

describe('mergePdfs', () => {
  it('keeps files and pages in the given order', async () => {
    const { outputs } = await mergePdfs({ items: [all('letter.pdf'), all('report.pdf')] }, noop);
    expect(outputs).toHaveLength(1);
    expect(outputs[0]!.name).toBe('letter-merged.pdf');
    expect(await pageTexts(outputs[0]!.blob)).toEqual([
      'LETTER-PAGE-1', 'LETTER-PAGE-2',
      'REPORT-PAGE-1', 'REPORT-PAGE-2', 'REPORT-PAGE-3', 'REPORT-PAGE-4', 'REPORT-PAGE-5',
    ]);
  });

  it('leaves out removed pages', async () => {
    const { outputs } = await mergePdfs({ items: [{ file: fixture('report.pdf'), skip: [0, 2, 3] }, all('letter.pdf')] }, noop);
    expect(await pageTexts(outputs[0]!.blob)).toEqual(['REPORT-PAGE-2', 'REPORT-PAGE-5', 'LETTER-PAGE-1', 'LETTER-PAGE-2']);
  });

  it('keeps page size and rotation', async () => {
    const { outputs } = await mergePdfs({ items: [all('letter.pdf'), all('report.pdf')] }, noop);
    const doc = await PDFDocument.load(await outputs[0]!.blob.arrayBuffer());
    expect(doc.getPage(1).getRotation().angle).toBe(90);
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    expect(doc.getPage(2).getSize()).toEqual({ width: 400, height: 500 });
  });

  it('keeps links between pages pointing at the merged pages', async () => {
    const { outputs } = await mergePdfs({ items: [all('letter.pdf'), all('report.pdf')] }, noop);
    const doc = await PDFDocument.load(await outputs[0]!.blob.arrayBuffer());
    const annots = doc.getPage(2).node.Annots()!;
    expect(annots.size()).toBe(4);
    const targets = annots.asArray().map((_, i) => {
      const annot = annots.lookup(i) as import('pdf-lib').PDFDict;
      return (annot.lookup(PDFName.of('Dest')) as import('pdf-lib').PDFArray).get(0);
    });
    expect(targets).toEqual([3, 4, 5, 6].map((i) => doc.getPage(i).ref));
  });

  it('keeps filled-in form values visible and says the form is now fixed', async () => {
    const { outputs, notes } = await mergePdfs({ items: [all('form.pdf'), all('report.pdf')] }, noop);
    expect((await pageTexts(outputs[0]!.blob))[0]).toContain('FILLED-IN-VALUE');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('form.pdf');
  });

  it('reports progress that only moves forward', async () => {
    const onProgress = vi.fn();
    await mergePdfs({ items: [all('letter.pdf'), all('report.pdf')] }, onProgress);
    const values = onProgress.mock.calls.map(([v]) => v as number);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(values.length).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ['locked.pdf', 'locked'],
    ['corrupt.pdf', 'corrupt'],
    ['not-a-pdf.pdf', 'unsupported'],
  ])('explains what is wrong with %s', async (name, code) => {
    await expect(mergePdfs({ items: [all('letter.pdf'), all(name)] }, noop)).rejects.toMatchObject({
      code,
      message: expect.stringContaining(name),
      hint: expect.stringMatching(/\w+/),
    });
  });

  it('rejects empty files and a merge with no pages left', async () => {
    await expect(mergePdfs({ items: [{ file: new File([], 'zero.pdf'), skip: [] }] }, noop)).rejects.toMatchObject({ code: 'empty' });
    await expect(mergePdfs({ items: [{ file: fixture('letter.pdf'), skip: [0, 1] }] }, noop)).rejects.toMatchObject({ code: 'empty' });
  });
});
