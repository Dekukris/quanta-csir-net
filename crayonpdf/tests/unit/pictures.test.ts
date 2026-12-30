import { clip, degrees, endPath, PDFDocument, popGraphicsState, pushGraphicsState, rectangle, StandardFonts } from 'pdf-lib';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import { dropItem, isChanged, moveBox, newPages, putItem, turnItem, zoomItem, type EditPage, type Item } from '../../src/lib/edit';
import { editPdf } from '../../src/lib/processors/edit';
import { renderPage } from '../../src/lib/processors/pdfToImages';
import { readPictures } from '../../src/lib/processors/pictures';
import { bytesOf, codec, renderEnv } from './helpers';

vi.setConfig({ testTimeout: 20_000 });
const ops = OPS as unknown as Record<string, number>;
const open = async (blob: Blob, index = 0) => (await renderEnv.open(new Uint8Array(await blob.arrayBuffer()))).getPage(index + 1);
const itemsOf = async (blob: Blob, index = 0): Promise<Item[]> =>
  (await readPictures(await open(blob, index), ops)).map(({ at, crop, ...box }, i) => ({ id: `s${i}`, ...box, kind: 'image', src: '', own: { src: index, at, ...(crop && { crop }) } }));
const save = async (blob: Blob, pages: EditPage[]) => {
  const { outputs, notes } = await editPdf({ file: new File([blob], 'a.pdf'), pages, quality: 'original' }, () => {}, codec, vi.fn());
  return { blob: outputs[0]!.blob, notes };
};
const build = async (draw: (doc: PDFDocument) => Promise<void>) => {
  const doc = await PDFDocument.create();
  await draw(doc);
  return new Blob([(await doc.save()) as Uint8Array<ArrayBuffer>]);
};
const card = (turn = 0) => build(async (doc) => {
  const photo = await doc.embedJpg(bytesOf('photo.jpg'));
  const page = doc.addPage([400, 300]);
  page.setRotation(degrees(turn));
  page.drawText('Words stay', { x: 20, y: 270, size: 12, font: await doc.embedFont(StandardFonts.Helvetica) });
  page.drawImage(photo, { x: 40, y: 100, width: 120, height: 80 });
});
const near = (n: number) => expect.closeTo(n, 1) as number;

describe('the PDF’s own pictures', () => {
  it.each([[0, { x: 40, y: 120, angle: 0 }], [90, { x: 180, y: 40, angle: 90 }], [180, { x: 360, y: 180, angle: 180 }], [270, { x: 120, y: 360, angle: 270 }]] as const)('are found, moved and sized on a page turned by %i°', async (turn, place) => {
    const file = await card(turn);
    const [item] = await itemsOf(file);
    expect(item).toMatchObject({ ...place, x: near(place.x), y: near(place.y), w: near(120), h: near(80) });
    const next = turnItem(zoomItem(moveBox(item!, { x: 30, y: 20 }, { width: 400, height: 400 }), 0.5), item!.angle + 90);
    const page = putItem(newPages(1)[0]!, next);
    expect(isChanged([page], 1)).toBe(true);
    const { blob, notes } = await save(file, [page]);
    expect(notes).toEqual([]);
    const after = await itemsOf(blob);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ x: near(next.x), y: near(next.y), w: near(60), h: near(40), angle: next.angle });
    // The same picture, not a copy of it.
    expect(blob.size).toBeLessThan(file.size + 2000);
  });

  it('leave the file when removed', async () => {
    const file = await card();
    const [item] = await itemsOf(file);
    const { blob, notes } = await save(file, [dropItem(newPages(1)[0]!, item!)]);
    expect(await itemsOf(blob)).toEqual([]);
    expect(notes).toEqual([]);
    expect(blob.size).toBeLessThan(5000);
    expect(file.size).toBeGreaterThan(bytesOf('photo.jpg').length);
  });

  it('stay for other pages that use them', async () => {
    const file = await build(async (doc) => {
      const photo = await doc.embedJpg(bytesOf('photo.jpg'));
      for (let i = 0; i < 2; i++) doc.addPage([300, 300]).drawImage(photo, { x: 10, y: 10, width: 60, height: 40 });
    });
    const [item] = await itemsOf(file);
    const [first, second] = newPages(2);
    const { blob, notes } = await save(file, [dropItem(first!, item!), second!]);
    expect([(await itemsOf(blob)).length, (await itemsOf(blob, 1)).length]).toEqual([0, 1]);
    expect(notes.join()).toContain('also listed for other pages');
  });

  it('one of several alike can be moved, and a copy leaves the first where it was', async () => {
    const file = await build(async (doc) => {
      const photo = await doc.embedJpg(bytesOf('photo.jpg'));
      const page = doc.addPage([400, 300]);
      for (let i = 0; i < 4; i++) page.drawImage(photo, { x: 10 + i * 90, y: 100, width: 60, height: 40 });
    });
    const items = await itemsOf(file);
    const moved = await save(file, [putItem(newPages(1)[0]!, { ...items[2]!, y: 20 })]);
    expect((await itemsOf(moved.blob)).map((i) => [Math.round(i.x), Math.round(i.y)])).toEqual([[10, 160], [100, 160], [280, 160], [190, 20]]);
    const copied = await save(file, [{ ...newPages(1)[0]!, items: [{ ...items[0]!, id: 'copy', y: 20 }] }]);
    expect(await itemsOf(copied.blob)).toHaveLength(5);
    // Drawn without one of them, the others are still there.
    const { createCanvas, loadImage } = await import('@napi-rs/canvas');
    const own = items[2]!.kind === 'image' ? items[2]!.own! : null;
    const picture = await loadImage(Buffer.from(await renderPage(await open(file), 1, 0.9, renderEnv, { shows: [], pictures: [own!.at], ops })));
    const pen = createCanvas(400, 300).getContext('2d');
    pen.drawImage(picture, 0, 0);
    const white = items.map((i) => [...pen.getImageData(Math.round(i.x + 8), Math.round(i.y + 8), 1, 1).data].slice(0, 3).every((v) => v > 245));
    expect(white).toEqual([false, false, true, false]);
  });

  it('keep the part that shows when they’re cropped', async () => {
    const file = await build(async (doc) => {
      const photo = await doc.embedJpg(bytesOf('photo.jpg'));
      const page = doc.addPage([400, 300]);
      page.pushOperators(pushGraphicsState(), rectangle(60, 100, 50, 50), clip(), endPath());
      page.drawImage(photo, { x: 40, y: 80, width: 120, height: 80 });
      page.pushOperators(popGraphicsState());
    });
    const [item] = await itemsOf(file);
    expect(item).toMatchObject({ x: near(60), y: near(150), w: near(50), h: near(50) });
    const { blob } = await save(file, [putItem(newPages(1)[0]!, { ...item!, x: 200, y: 20 })]);
    expect((await itemsOf(blob))[0]).toMatchObject({ x: near(200), y: near(20), w: near(50), h: near(50), own: { crop: { x: expect.closeTo(1 / 6, 2) as number, y: expect.closeTo(0.125, 2) as number } } });
  });

  it('that fill the page are left alone', async () => {
    const file = await build(async (doc) => {
      doc.addPage([300, 200]).drawImage(await doc.embedJpg(bytesOf('photo.jpg')), { x: 0, y: 0, width: 300, height: 200 });
    });
    expect(await itemsOf(file)).toEqual([]);
  });
});
