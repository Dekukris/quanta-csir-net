import { AppError } from '../errors';
import type { ResizeMode } from '../types';
import { safeScale, scaled } from './codec';

/** Pixel size after resizing. Unless `stretch` is set, the picture keeps its shape and fits inside the box. */
export function resizedTo(width: number, height: number, mode: ResizeMode): [number, number] {
  if (mode.kind === 'target') return [width, height];
  let size: [number, number];
  if (mode.kind === 'percent') {
    if (!(mode.percent > 0)) throw new AppError('bad-range', 'Enter a percentage above zero.', 'For example, 50 halves the width and height.');
    size = scaled(width, height, mode.percent / 100);
  } else {
    const { width: w, height: h, stretch } = mode;
    if ((w !== null && !(w >= 1)) || (h !== null && !(h >= 1)) || (w === null && h === null)) {
      throw new AppError('bad-range', 'Enter a width, a height or both.', 'Use whole numbers of pixels, 1 or more.');
    }
    size = stretch && w && h ? [Math.round(w), Math.round(h)] : scaled(width, height, Math.min(w ? w / width : Infinity, h ? h / height : Infinity));
  }
  return scaled(size[0], size[1], safeScale(size[0], size[1], 1));
}
