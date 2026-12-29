// Draws the app icons for home screens from public/icon.svg.
import { readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const svg = readFileSync('public/icon.svg', 'utf8');
async function draw(name, size, { square = false, scale = 1 } = {}) {
  const image = await loadImage(Buffer.from(svg.replace('<svg ', `<svg width="${size}" height="${size}" `)));
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (square) {
    ctx.fillStyle = '#1d4fc4'; // phones cut their own corners
    ctx.fillRect(0, 0, size, size);
  }
  const inner = size * scale;
  ctx.drawImage(image, (size - inner) / 2, (size - inner) / 2, inner, inner);
  writeFileSync(`public/${name}`, canvas.toBuffer('image/png'));
}
await draw('icon-192.png', 192);
await draw('icon-512.png', 512);
await draw('icon-maskable.png', 512, { square: true, scale: 0.8 });
await draw('apple-touch-icon.png', 180, { square: true, scale: 0.9 });
