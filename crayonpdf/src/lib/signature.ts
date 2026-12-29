import { AppError } from './errors';

/** Read a picture as a PNG data URL. `clear` makes the paper around a signature see-through. */
export async function readPicture(file: File, clear: boolean): Promise<{ src: string; ratio: number }> {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new AppError('corrupt', `“${file.name}” can’t be read as a picture.`, 'Choose a JPG, PNG or WebP image.');
  }
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  if (clear) {
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    clearPaper(image.data);
    ctx.putImageData(image, 0, 0);
  }
  return { src: canvas.toDataURL('image/png'), ratio: canvas.height / canvas.width };
}

/** Fade out everything about as bright as the paper, which is taken to be the most common brightness. */
export function clearPaper(data: Uint8ClampedArray) {
  const light = (i: number) => (data[i]! * 299 + data[i + 1]! * 587 + data[i + 2]! * 114) / 1000;
  const counts = new Uint32Array(26);
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 128) counts[Math.floor(light(i) / 10)]!++;
  const paper = counts.indexOf(Math.max(...counts)) * 10 + 5;
  for (let i = 0; i < data.length; i += 4) {
    const ink = (paper * 0.88 - light(i)) / (paper * 0.35);
    data[i + 3] = data[i + 3]! * Math.min(1, Math.max(0, ink));
  }
}
