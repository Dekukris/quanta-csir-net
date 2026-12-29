// Regenerates tests/fixtures and public/sample.pdf. Run with `npm run fixtures`.
// locked.pdf comes from make-locked-fixture.py, because pdf-lib can't encrypt.
import { writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { degrees, PDFDocument, PDFName, rgb, StandardFonts } from 'pdf-lib';

const at = (path) => new URL(`../${path}`, import.meta.url);
const fixture = (name, data) => writeFileSync(at(`tests/fixtures/${name}`), data);

/** Four solid quadrants, so tests can tell which way up an image is: red green / blue yellow. */
function quadrants(width, height, alpha = false) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const colors = ['#e02020', '#20a040', '#2040e0', '#f0d020'];
  colors.forEach((color, i) => {
    if (alpha && i === 3) return; // leave bottom-right transparent
    ctx.fillStyle = color;
    ctx.fillRect((i % 2) * (width / 2), i > 1 ? height / 2 : 0, width / 2, height / 2);
  });
  return canvas;
}

function link(doc, page, rect, target) {
  return doc.context.register(
    doc.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], P: page.ref, Dest: [target.ref, 'Fit'],
    }),
  );
}

async function report() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = Array.from({ length: 5 }, () => doc.addPage([400, 500]));
  pages.forEach((page, i) => {
    page.drawText(`REPORT-PAGE-${i + 1}`, { x: 40, y: 420, size: 28, font });
  });
  pages[0].node.set(
    PDFName.of('Annots'),
    doc.context.obj(pages.slice(1).map((p, i) => link(doc, pages[0], [40, 300 - i * 30, 200, 320 - i * 30], p))),
  );
  fixture('report.pdf', await doc.save());
}

async function letter() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (const n of [1, 2]) {
    const page = doc.addPage([612, 792]);
    page.drawText(`LETTER-PAGE-${n}`, { x: 60, y: 700, size: 24, font });
    if (n === 2) page.setRotation(degrees(90));
  }
  fixture('letter.pdf', await doc.save());
}

async function form() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  const field = doc.getForm().createTextField('applicant.name');
  field.setText('FILLED-IN-VALUE');
  field.addToPage(page, { x: 40, y: 200, width: 220, height: 30 });
  fixture('form.pdf', await doc.save());
}

async function sample() {
  const doc = await PDFDocument.create();
  doc.setTitle('CrayonPDF sample');
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = await doc.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.1, 0.11, 0.17);
  const pages = [
    ['Red', [0.87, 0.24, 0.2], 'This sample has four pages, one per crayon.', 'Try splitting it, or turning it into JPGs.'],
    ['Blue', [0.14, 0.38, 0.85], 'Drag files into the order you want', 'before you merge them.'],
    ['Green', [0.13, 0.55, 0.33], 'Everything runs in your browser.', 'This file never leaves your device.'],
    ['Yellow', [0.95, 0.74, 0.13], 'Last page.', 'Go and draw something.'],
  ];
  for (const [i, [title, color, a, b]] of pages.entries()) {
    const page = doc.addPage([595.28, 841.89]);
    const fill = rgb(...color);
    // A crayon scribble: one thick zigzag line.
    let path = 'M 0 0';
    for (let s = 1; s <= 16; s++) path += ` L ${s % 2 ? 470 : 6 + ((s * 7) % 11)} ${s * 17}`;
    page.drawSvgPath(path, { x: 62, y: 740, borderColor: fill, borderWidth: 15, borderLineCap: 1 });
    page.drawText(title, { x: 60, y: 370, size: 64, font: bold, color: ink });
    page.drawText(a, { x: 62, y: 318, size: 19, font: text, color: ink });
    page.drawText(b, { x: 62, y: 290, size: 19, font: text, color: ink });
    page.drawText(`Page ${i + 1} of ${pages.length}`, { x: 62, y: 60, size: 12, font: text, color: ink });
  }
  writeFileSync(at('public/sample.pdf'), await doc.save());
}

/** Add grain, so a JPG has photo-like detail to compress. Seeded, so the output never changes. */
function grain(canvas) {
  const ctx = canvas.getContext('2d');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let seed = 7;
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const shift = (seed / 2147483648 - 0.5) * 30;
    for (let c = 0; c < 3; c++) image.data[i + c] += shift;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** A picture-heavy PDF: one JPG used twice, a see-through PNG, and text. */
async function photos() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const jpg = await doc.embedJpg(grain(quadrants(1800, 1200)).toBuffer('image/jpeg', 95));
  const png = await doc.embedPng(grain(quadrants(600, 600)).toBuffer('image/png'));
  for (const image of [jpg, png, jpg]) {
    const page = doc.addPage([612, 792]);
    page.drawText('STAYS-REAL-TEXT', { x: 56, y: 740, size: 20, font });
    page.drawImage(image, { x: 56, y: 200, width: 500, height: 500 * (image.height / image.width) });
  }
  fixture('photos.pdf', await doc.save());
}

/** A sheet of paper lying at an angle on a dark desk, photographed slightly from the side. */
function desk() {
  const canvas = createCanvas(1200, 1600);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4a3a2c';
  ctx.fillRect(0, 0, 1200, 1600);
  const corners = [[230, 210], [1010, 300], [960, 1400], [140, 1290]];
  const at = (u, v) => [0, 1].map((k) =>
    (corners[0][k] * (1 - u) + corners[1][k] * u) * (1 - v) + (corners[3][k] * (1 - u) + corners[2][k] * u) * v);
  const shape = (points, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.fill();
  };
  shape(corners, '#f4f1ea');
  const patch = (u, v, w, h, color) => shape([at(u, v), at(u + w, v), at(u + w, v + h), at(u, v + h)], color);
  // Coloured squares at the quarter points, and lines of "text" in between.
  [['#e02020', 0.2, 0.2], ['#20a040', 0.7, 0.2], ['#2040e0', 0.2, 0.7], ['#f0d020', 0.7, 0.7]].forEach(([c, u, v]) => patch(u, v, 0.1, 0.1, c));
  for (let v = 0.36; v < 0.64; v += 0.04) patch(0.12, v, 0.76, 0.012, '#222');
  fixture('desk.jpg', grain(canvas).toBuffer('image/jpeg', 90));
}

function images() {
  const jpeg = grain(quadrants(900, 600)).toBuffer('image/jpeg', 90);
  fixture('photo.jpg', jpeg);
  fixture('logo.png', quadrants(400, 400, true).toBuffer('image/png'));
  fixture('photo.webp', quadrants(600, 300).toBuffer('image/webp', 90));
}

await Promise.all([report(), letter(), form(), sample(), photos()]);
images();
desk();
fixture('corrupt.pdf', '%PDF-1.7\nthis file stops being a PDF right about here');
fixture('not-a-pdf.pdf', 'Dear diary, this is just text.');
