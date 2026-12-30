import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import { canRetype, following, goneOf, itemOf, ownLetters, putText, newPages, type EditPage, type Lifted, type TextItem } from '../../src/lib/edit';
import { cutOut } from '../../src/lib/processors/cutText';
import { editPdf } from '../../src/lib/processors/edit';
import { readRuns } from '../../src/lib/processors/textRuns';
import { codec, fixture, pageTexts, renderEnv } from './helpers';

vi.setConfig({ testTimeout: 20_000 });
const readPage = async (blob: Blob, index = 0) => {
  const doc = await renderEnv.open(new Uint8Array(await blob.arrayBuffer()));
  const page = await doc.getPage(index + 1);
  const { width, height } = page.getViewport({ scale: 1 });
  return { ...(await readRuns(page, OPS as unknown as Record<string, number>)), size: { width, height } };
};
/** What the screen does, with widths that come from the PDF's own font. */
const fit = (item: TextItem): TextItem => {
  const lines = item.text.split('\n');
  const widths = ownLetters({ ...item, lines })?.map((l) => l.at(-1)!.x);
  return { ...item, lines, w: widths ? Math.max(...widths) : item.text.length * item.size * 0.5 };
};
async function retype(blob: Blob, find: string, text: string, change: Partial<TextItem> = {}, index = 0): Promise<EditPage> {
  const { runs, fonts, shows, size } = await readPage(blob, index);
  const run = runs.find((r) => r.text === find)!;
  expect(run, runs.map((r) => r.text).join('|')).toBeTruthy();
  const make = (r: typeof run) => ({ item: fit(itemOf(r, fonts[r.font]!, index, size)), gone: goneOf(r, shows) });
  const { item: was, gone } = make(run);
  const lifted: Lifted = { was, gone, after: following(run, runs).map(make) };
  return putText(newPages(index + 1)[index]!, fit({ ...was, ...change, text }), lifted);
}
const save = async (blob: Blob, page: EditPage, drawText = vi.fn()) => {
  const { outputs, notes } = await editPdf({ file: new File([blob], 'a.pdf'), pages: [page], quality: 'original' }, () => {}, codec, drawText);
  return { blob: outputs[0]!.blob, notes, bytes: new TextDecoder('latin1').decode(await outputs[0]!.blob.arrayBuffer()) };
};
const build = async (draw: (doc: PDFDocument) => Promise<void>) => {
  const doc = await PDFDocument.create();
  await draw(doc);
  return new Blob([(await doc.save()) as Uint8Array<ArrayBuffer>]);
};
const invoice = (turn = 0) => build(async (doc) => {
  const plain = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const page = doc.addPage([400, 300]);
  page.setRotation(degrees(turn));
  page.drawText('Total due: ', { x: 40, y: 200, size: 14, font: plain });
  page.drawText('450 rupees', { x: 40 + plain.widthOfTextAtSize('Total due: ', 14), y: 200, size: 14, font: bold, color: rgb(1, 0, 0) });
  page.drawText('Secret 12345', { x: 40, y: 150, size: 12, font: plain });
});

describe('changing a PDF’s own text', () => {
  it('knows where each line is, and how it looks', async () => {
    const { runs, shows } = await readPage(await invoice());
    expect(shows).toBe(3);
    expect(runs.map((r) => r.text)).toEqual(['Total due:', '450 rupees', 'Secret 12345']);
    expect(runs[1]).toMatchObject({ y: 100, size: 14, color: '#ff0000', bold: true, face: 'serif', angle: 0, stretch: 1 });
    expect(runs[2]).toMatchObject({ x: 40, bold: false });
  });

  it.each([0, 90, 180, 270])('writes in the same font and place on a page turned by %i°, and the old words are gone', async (turn) => {
    const file = await invoice(turn);
    const before = (await readPage(file)).runs[2]!;
    const { blob, notes } = await save(file, await retype(file, 'Secret 12345', 'Secret 54321'));
    expect(notes).toEqual([]);
    const { runs } = await readPage(blob);
    expect(runs.map((r) => r.text)).toEqual(['Total due:', '450 rupees', 'Secret 54321']);
    const after = runs[2]!;
    for (const key of ['x', 'y', 'width', 'size', 'angle'] as const) expect(after[key], key).toBeCloseTo(before[key], 0);
    expect(after).toMatchObject({ face: 'serif', color: '#000000' });
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    expect(doc.getPage(0).node.Resources()!.toString()).toContain('Times-Roman');
    // Nothing in the file still says it, not even something no page uses.
    const words = [...doc.context.enumerateIndirectObjects()].map(([, o]) => ('getContents' in o ? '' : o.toString())).join();
    expect(words).not.toContain('12345');
  });

  it('the rest of the line makes room', async () => {
    const file = await invoice();
    const old = (await readPage(file)).runs;
    const page = await retype(file, 'Total due:', 'Total due soon:', {});
    expect(page.items).toHaveLength(2);
    const { runs } = await readPage((await save(file, page)).blob);
    const price = runs.find((r) => r.text.includes('450'))!;
    expect(price.x).toBeGreaterThan(old[1]!.x + 15);
    expect(price).toMatchObject({ color: '#ff0000', bold: true });
    // And again when it's changed a second time.
    const [first, second] = page.items as TextItem[];
    const next = putText(page, fit({ ...first!, text: 'Total:' }), null).items as TextItem[];
    expect(next[1]!.x).toBeLessThan(second!.x - 20);
  });

  it('emptying a line removes it, and leaving it alone changes nothing', async () => {
    const file = await invoice();
    const page = await retype(file, 'Secret 12345', ' ');
    expect(page.items).toEqual([]);
    expect(await pageTexts((await save(file, page)).blob)).toEqual(['Total due: 450 rupees']);
    expect((await retype(file, 'Secret 12345', 'Secret 12345')).gone).toBeUndefined();
  });

  it('uses a standard font of the same kind for bold, or letters the PDF doesn’t have', async () => {
    const file = await invoice();
    const { blob } = await save(file, await retype(file, 'Secret 12345', 'Secret 12345', { bold: true }));
    expect((await readPage(blob)).runs[2]).toMatchObject({ text: 'Secret 12345', bold: true, face: 'serif' });
    const zebra = await save(file, await retype(file, 'Secret 12345', 'Zebra'));
    expect((await readPage(zebra.blob)).runs[2]).toMatchObject({ text: 'Zebra', face: 'serif' });
  });

  it('text with a second copy for screen readers loses both', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([300, 300]);
    const name = page.node.newFontDictionary('F', font.ref).toString();
    const content = `BI /W 1 /H 1 /BPC 8 /CS /G ID (EI Tj) x\nEI\n% (no) Tj\n/Span <</ActualText (private words)>> BDC BT ${name} 12 Tf 20 200 Td [(priv) 20 (ate\\) w) -10 (ords)] TJ (next) ' EMC ET BT 20 100 Td (kept) Tj ET`;
    page.node.set((await import('pdf-lib')).PDFName.of('Contents'), doc.context.register(doc.context.stream(content)));
    const uses = cutOut(doc, page, [[0, 5000]], 3).fonts;
    expect([...uses!.values()]).toEqual([name.slice(1)]);
    const { bytes } = { bytes: new TextDecoder('latin1').decode((page.node.Contents() as unknown as { getUnencodedContents?: () => Uint8Array; }).getUnencodedContents?.() ?? (await import('pdf-lib')).decodePDFRawStream(page.node.Contents() as never).decode()) };
    expect(bytes).toContain('/Span BMC');
    expect(bytes).toContain('[-5000] TJ (next)');
    expect(bytes).toContain('(EI Tj) x\nEI');
    expect(bytes).not.toMatch(/private|priv\)/);
  });

  it('covers the old words, and says so, when the file isn’t written the way it was read', async () => {
    const file = await invoice();
    const page = await retype(file, 'Secret 12345', 'Hello');
    page.gone![0]!.total = 99;
    const { notes } = await save(file, page);
    expect(notes[0]).toMatch(/covered in white/);
  });

  it('leaves out what can’t be written back', () => {
    expect(canRetype({ text: 'नमस्ते 1' })).toBe(true);
    expect(canRetype({ text: 'سلام' })).toBe(false);
    expect(canRetype({ text: '\uf0b7' })).toBe(false);
  });

  it('pages without text of their own have nothing to change', async () => {
    expect((await readPage(fixture('form.pdf'))).runs).toEqual([]);
  });
});
