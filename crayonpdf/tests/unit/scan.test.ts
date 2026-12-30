import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { estimators } from '../../src/lib/processors/estimate';
import { detectScan, renderScan, scanPages } from '../../src/lib/processors/scan';
import { FULL, textTilt, toGray } from '../../src/lib/processors/scanGeometry';
import { codec, fixture, nameColor } from './helpers';

const file = (canvas: Canvas) => new File([new Uint8Array(canvas.toBuffer('image/png'))], 'x.png');

/** A page of dark lines filling the whole photo, tilted by some degrees. */
function tilted(degrees: number, background = '#fff') {
  const canvas = createCanvas(600, 800);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 600, 800);
  ctx.translate(300, 400);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.fillStyle = '#111';
  for (let y = -250; y <= 250; y += 30) ctx.fillRect(-200, y, 400 - (y % 7) * 12, 9);
  return canvas;
}

describe('finding the page', () => {
  it('finds the corners of paper on a desk', async () => {
    const { quad, found } = await detectScan(fixture('desk.jpg'), codec);
    expect(found).toBe('edges');
    const expected = [[230, 210], [1010, 300], [960, 1400], [140, 1290]];
    quad.forEach((p, i) => {
      expect(Math.abs(p.x * 1200 - expected[i]![0]!)).toBeLessThan(12);
      expect(Math.abs(p.y * 1600 - expected[i]![1]!)).toBeLessThan(12);
    });
  });
  it.each([-6, -2, 3, 7])('measures a tilt of %i degrees', async (degrees) => {
    const image = await codec.decode(file(tilted(degrees)));
    expect(textTilt(toGray(image.pixels(360, 480)), 360, 480)).toBeCloseTo(degrees, 0);
    const { quad, found } = await detectScan(file(tilted(degrees)), codec);
    expect(found).toBe('tilt');
    const straight = await renderScan(file(tilted(degrees)), quad, 'gray', 800, 0.95, codec);
    const again = await codec.decode(new Blob([straight as Uint8Array<ArrayBuffer>]));
    expect(textTilt(toGray(again.pixels(360, 480)), 360, 480)).toBe(0);
  });
  it('leaves straight and blank pages alone', async () => {
    expect((await detectScan(file(tilted(0)), codec)).quad).toEqual(FULL);
    expect((await detectScan(file(createCanvas(300, 400)), codec)).quad).toEqual(FULL);
  });
});

describe('scanPages', () => {
  it('flattens the page, removes the desk and keeps everything the right way up', async () => {
    const { quad } = await detectScan(fixture('desk.jpg'), codec);
    const image = await loadImage(Buffer.from(await renderScan(fixture('desk.jpg'), quad, 'original', 1000, 0.9, codec)));
    const ctx = createCanvas(image.width, image.height).getContext('2d');
    ctx.drawImage(image, 0, 0);
    const at = (u: number, v: number) => [...ctx.getImageData(Math.floor(image.width * u), Math.floor(image.height * v), 1, 1).data];
    expect([at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75)].map(nameColor)).toEqual(['red', 'green', 'blue', 'yellow']);
    for (const [u, v] of [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]] as const) expect(at(u, v)[0]).toBeGreaterThan(200);
  });
  it('doc whitens the paper, shadow and all, and keeps coloured ink', async () => {
    const canvas = tilted(0, '#f3e6c8'); // yellowish paper
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#c0392b';
    ctx.fillRect(440, 90, 60, 30); // a stamp
    ctx.fillStyle = '#101010';
    ctx.fillRect(40, 640, 260, 120); // a solid dark block
    const shade = ctx.createLinearGradient(0, 0, 600, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 600, 800);
    const look = async (filter: 'doc' | 'gray' | 'bw') => {
      const page = await codec.decode(new Blob([(await renderScan(file(canvas), FULL, filter, 800, 0.95, codec)) as Uint8Array<ArrayBuffer>]));
      const { data } = page.pixels(600, 800);
      return (x: number, y: number) => Array.from(data.slice((y * 600 + x) * 4, (y * 600 + x) * 4 + 3)) as [number, number, number];
    };
    const doc = await look('doc');
    for (const [x, y] of [[20, 20], [580, 60], [580, 700]] as const) expect(Math.min(...doc(x, y))).toBeGreaterThan(245);
    expect(doc(300, 394)[0]).toBeLessThan(40);
    const [r, g, b] = doc(470, 105);
    expect(r - Math.max(g, b)).toBeGreaterThan(90);
    const gray = await look('gray');
    expect(new Set(gray(470, 105)).size).toBeLessThanOrEqual(3);
    expect(Math.min(...gray(580, 700))).toBeGreaterThan(245);
    for (const filter of ['doc', 'gray', 'bw'] as const) expect((await look(filter))(170, 700)[0], filter).toBeLessThan(40);
  });
  it('black and white leaves only black and white, even under a shadow', async () => {
    const canvas = tilted(0, '#eee');
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const shade = ctx.createLinearGradient(0, 0, 600, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 600, 800);
    const page = await codec.decode(new Blob([(await renderScan(file(canvas), FULL, 'bw', 800, 0.95, codec)) as Uint8Array<ArrayBuffer>]));
    const gray = toGray(page.pixels(600, 800));
    expect(gray[60 * 600 + 580]).toBeGreaterThan(240); // shadowed blank paper turns white
    expect(gray[394 * 600 + 300]).toBeLessThan(20); // ink stays black
  });
  it('makes one PDF or separate JPGs, smaller at lower quality', async () => {
    const pages = ['desk.jpg', 'photo.jpg'].map((name) => ({ file: fixture(name), quad: FULL, filter: 'gray' as const }));
    const pdf = await scanPages({ pages, options: { quality: 'high', output: 'pdf' } }, () => {}, codec);
    expect((await PDFDocument.load(await pdf.outputs[0]!.blob.arrayBuffer())).getPageCount()).toBe(2);
    const low = { pages, options: { quality: 'low', output: 'jpg' } } as const;
    const jpg = await scanPages({ ...low }, () => {}, codec);
    expect(jpg.outputs.map((o) => o.name)).toEqual(['scan-page-1.jpg', 'scan-page-2.jpg']);
    const size = jpg.outputs.reduce((s, o) => s + o.blob.size, 0);
    expect(size).toBeLessThan(pdf.outputs[0]!.blob.size);
    expect(await estimators.scan({ ...low }, codec)).toBe(size);
  });
});
