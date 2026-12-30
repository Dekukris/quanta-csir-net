import type { Point, Quad, ScanFilter } from '../types';
import type { Pixels } from './codec';

export const FULL: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
const area = (points: Point[]) =>
  Math.abs(points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]!; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;

export function toGray({ data, width, height }: Pixels): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 150 + data[i * 4 + 2]! * 29) >> 8;
  return gray;
}

/** Otsu's method: the brightness that best separates light from dark. */
export function threshold(gray: Uint8Array): number {
  const histogram = Array.from({ length: 256 }, () => 0);
  for (const v of gray) histogram[v]!++;
  const sum = histogram.reduce((s, count, v) => s + count * v, 0);
  let [below, sumBelow, best, at] = [0, 0, -1, 128];
  for (let t = 0; t < 256; t++) {
    below += histogram[t]!;
    sumBelow += t * histogram[t]!;
    const above = gray.length - below;
    if (!below || !above) continue;
    const gap = sumBelow / below - (sum - sumBelow) / above;
    const score = below * above * gap * gap;
    if (score > best) [best, at] = [score, t];
  }
  return at;
}

/** Outline points of the largest bright patch, which on a scan photo is the paper. */
function brightPatch(gray: Uint8Array, width: number, height: number) {
  const cut = threshold(gray);
  const seen = new Uint8Array(gray.length);
  const stack: number[] = [];
  let best: { size: number; points: Point[] } = { size: 0, points: [] };
  for (let start = 0; start < gray.length; start++) {
    if (seen[start] || gray[start]! <= cut) continue;
    const left = new Int32Array(height).fill(-1);
    const right = new Int32Array(height).fill(-1);
    let size = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % width;
      const y = (i - x) / width;
      size++;
      if (left[y] === -1 || x < left[y]!) left[y] = x;
      if (x > right[y]!) right[y] = x;
      for (const next of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= gray.length || seen[next] || gray[next]! <= cut) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    if (size <= best.size) continue;
    const points: Point[] = [];
    for (let y = 0; y < height; y++) {
      if (left[y] === -1) continue;
      for (const [x, dy] of [[left[y]!, 0], [left[y]!, 1], [right[y]! + 1, 0], [right[y]! + 1, 1]] as const) points.push({ x, y: y + dy });
    }
    best = { size, points };
  }
  return best;
}

function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

/** The largest four-cornered shape whose corners lie on the hull. */
function largestQuad(points: Point[]): Point[] {
  let shape = points;
  while (shape.length > 60) shape = shape.filter((_, i) => i % 2 === 0);
  let best: Point[] = [];
  let bestArea = 0;
  for (let i = 0; i < shape.length; i++) {
    for (let j = i + 2; j < shape.length; j++) {
      const [a, c] = [shape[i]!, shape[j]!];
      let [b, d, up, down] = [a, a, 0, 0];
      for (let k = 0; k < shape.length; k++) {
        const side = cross(a, c, shape[k]!);
        if (side > up) [up, b] = [side, shape[k]!];
        if (-side > down) [down, d] = [-side, shape[k]!];
      }
      if (up + down > bestArea) [bestArea, best] = [up + down, [a, b, c, d]];
    }
  }
  return best;
}

/** Clockwise from the top-left corner. */
export function orderCorners(points: Point[]): Quad {
  const cx = points.reduce((s, p) => s + p.x, 0) / 4;
  const cy = points.reduce((s, p) => s + p.y, 0) / 4;
  const round = [...points].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  const first = round.reduce((best, p, i) => (p.x + p.y < round[best]!.x + round[best]!.y ? i : best), 0);
  return [0, 1, 2, 3].map((i) => round[(first + i) % 4]!) as Quad;
}

/** Tilt of the text lines in degrees, or 0 if there's no clear tilt. Straight lines give the sharpest rows. */
export function textTilt(gray: Uint8Array, width: number, height: number): number {
  const cut = threshold(gray);
  const dark: number[] = [];
  for (let i = 0; i < gray.length; i++) if (gray[i]! <= cut) dark.push(i);
  if (dark.length < 50 || dark.length > gray.length * 0.4) return 0; // blank page or a photo, not text
  const score = (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Float64Array(height * 2 + width);
    for (const i of dark) {
      const x = i % width;
      rows[Math.round((i - x) / width - x * slope + width / 2)]!++;
    }
    let sum = 0;
    for (let y = 1; y < rows.length; y++) sum += (rows[y]! - rows[y - 1]!) ** 2;
    return sum;
  };
  const level = score(0);
  let [best, tilt] = [level, 0];
  for (let degrees = -10; degrees <= 10; degrees += 0.25) {
    const s = score(degrees);
    if (s > best) [best, tilt] = [s, degrees];
  }
  return Math.abs(tilt) >= 0.5 && best > level * 1.15 ? tilt : 0;
}

export interface Detection {
  quad: Quad;
  /** What was found: the paper's edges, a tilted page that fills the photo, or neither. */
  found: 'edges' | 'tilt' | 'none';
}

/** Find the paper in a photo. Works best with light paper on a darker surface. */
export function detectPage(pixels: Pixels): Detection {
  const { width, height } = pixels;
  const gray = toGray(pixels);
  const total = width * height;
  const patch = brightPatch(gray, width, height);
  if (patch.size > total * 0.12) {
    const outline = hull(patch.points);
    const corners = largestQuad(outline);
    const shape = area(corners);
    const isPaper = corners.length === 4 && shape / area(outline) > 0.9 && patch.size / shape > 0.6;
    if (isPaper && shape < total * 0.96) {
      return { quad: orderCorners(corners).map((p) => ({ x: p.x / width, y: p.y / height })) as Quad, found: 'edges' };
    }
  }
  const tilt = textTilt(gray, width, height);
  if (!tilt) return { quad: FULL, found: 'none' };
  const angle = (tilt * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // Turn the frame to match the text. Corners may land outside the photo; those areas come out white.
  const quad = FULL.map(({ x, y }) => {
    const [dx, dy] = [(x - 0.5) * width, (y - 0.5) * height];
    return { x: 0.5 + (dx * cos - dy * sin) / width, y: 0.5 + (dx * sin + dy * cos) / height };
  }) as Quad;
  return { quad, found: 'tilt' };
}

/** Pixel size of the straightened page inside an image of the given size. */
export function flatSize(quad: Quad, width: number, height: number, longest: number): [number, number] {
  const [a, b, c, d] = quad.map((p) => ({ x: p.x * width, y: p.y * height })) as Quad;
  const w = Math.max(distance(a, b), distance(d, c), 1);
  const h = Math.max(distance(a, d), distance(b, c), 1);
  const scale = Math.min(1, longest / Math.max(w, h));
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}

/** Flatten the four-cornered area into a straight rectangle. */
export function flatten(source: Pixels, quad: Quad, width: number, height: number): Pixels {
  const [p0, p1, p2, p3] = quad.map((p) => ({ x: p.x * source.width, y: p.y * source.height })) as Quad;
  // Projective map from the unit square to the quad.
  const [dx1, dx2, sx] = [p1.x - p2.x, p3.x - p2.x, p0.x - p1.x + p2.x - p3.x];
  const [dy1, dy2, sy] = [p1.y - p2.y, p3.y - p2.y, p0.y - p1.y + p2.y - p3.y];
  const det = dx1 * dy2 - dx2 * dy1 || 1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const [a, b] = [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x];
  const [d, e] = [p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y];
  const out = new Uint8ClampedArray(width * height * 4).fill(255);
  const { data, width: sw, height: sh } = source;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const w = g * u + h * v + 1;
      const px = (a * u + b * v + p0.x) / w - 0.5;
      const py = (d * u + e * v + p0.y) / w - 0.5;
      if (px < -0.5 || py < -0.5 || px > sw - 0.5 || py > sh - 0.5) continue;
      const x0 = Math.max(0, Math.floor(px));
      const y0 = Math.max(0, Math.floor(py));
      const [x1, y1] = [Math.min(sw - 1, x0 + 1), Math.min(sh - 1, y0 + 1)];
      const [fx, fy] = [Math.max(0, px - x0), Math.max(0, py - y0)];
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = data[(y0 * sw + x0) * 4 + c]! * (1 - fx) + data[(y0 * sw + x1) * 4 + c]! * fx;
        const bottom = data[(y1 * sw + x0) * 4 + c]! * (1 - fx) + data[(y1 * sw + x1) * 4 + c]! * fx;
        out[o + c] = top * (1 - fy) + bottom * fy;
      }
    }
  }
  return { data: out, width, height };
}

/** Changes the pixels in place. */
export function applyFilter(pixels: Pixels, filter: ScanFilter): Pixels {
  if (filter === 'original') return pixels;
  cleanPaper(pixels); // the others all start from white paper
  if (filter === 'doc') return pixels;
  const { data, width, height } = pixels;
  const gray = toGray(pixels);
  const put = (i: number, v: number) => (data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v);
  if (filter === 'gray') {
    gray.forEach((v, i) => put(i, v));
    return pixels;
  }
  // Black and white: compare each pixel with its neighbourhood, so shadows across the page don't matter.
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x]!;
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1]! + row;
    }
  }
  const reach = Math.max(4, Math.round(Math.max(width, height) / 32));
  const edge = Math.round(Math.max(width, height) * 0.006); // slivers of the table
  const ink = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const [y0, y1] = [Math.max(0, y - reach), Math.min(height, y + reach + 1)];
    for (let x = 0; x < width; x++) {
      const [x0, x1] = [Math.max(0, x - reach), Math.min(width, x + reach + 1)];
      const sum = sums[y1 * (width + 1) + x1]! - sums[y0 * (width + 1) + x1]! - sums[y1 * (width + 1) + x0]! + sums[y0 * (width + 1) + x0]!;
      const v = gray[y * width + x]!;
      const outside = x < edge || y < edge || x >= width - edge || y >= height - edge;
      // The first test keeps large dark or coloured areas solid. The paper is white by now, so nothing else is this dark.
      if (!outside && (v < 140 || v * (x1 - x0) * (y1 - y0) < sum * 0.86)) ink[y * width + x] = 1;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let black = ink[i]!;
      if (black) {
        let near = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) near += ink[(y + dy) * width + x + dx] ?? 0;
        if (near < 3) black = 0; // a speck
      }
      put(i, black ? 0 : 255);
    }
  }
  return pixels;
}

/**
 * Like a flatbed scanner: works out how bright the bare paper is around every spot, and divides that out. Shadows,
 * folds and yellow light go, and the paper comes out white, while ink, stamps and pictures keep their colours.
 */
function cleanPaper(pixels: Pixels): Pixels {
  const { data, width, height } = pixels;
  const cell = Math.max(8, Math.round(Math.max(width, height) / 48));
  const [across, down] = [Math.ceil(width / cell), Math.ceil(height / cell)];
  // The paper in each cell: its brighter pixels, per colour.
  const paper = [0, 1, 2].map((channel) => {
    const grid = new Float32Array(across * down);
    const counts = new Uint32Array(256);
    for (let cy = 0; cy < down; cy++) {
      for (let cx = 0; cx < across; cx++) {
        counts.fill(0);
        let total = 0;
        for (let y = cy * cell; y < Math.min(height, (cy + 1) * cell); y += 2) {
          for (let x = cx * cell; x < Math.min(width, (cx + 1) * cell); x += 2) {
            counts[data[(y * width + x) * 4 + channel]!]!++;
            total++;
          }
        }
        let value = 255;
        for (let brighter = 0; value > 0 && (brighter += counts[value]!) < total * 0.2;) value--;
        grid[cy * across + cx] = value;
      }
    }
    // Reach over large letters and small pictures, then smooth. Big dark areas are pictures, not shadow: they stay dark.
    const usual = [...grid].sort((a, b) => a - b)[Math.floor(grid.length * 0.8)]!;
    const spread = around(grid, across, down, 1, (near) => Math.max(...near));
    return around(spread, across, down, 2, (near) => near.reduce((a, b) => a + b, 0) / near.length).map((v) => Math.max(v, usual * 0.5, 1));
  });
  for (let y = 0; y < height; y++) {
    const gy = Math.min(down - 1, Math.max(0, (y + 0.5) / cell - 0.5));
    const y0 = Math.floor(gy);
    const y1 = Math.min(down - 1, y0 + 1);
    const fy = gy - y0;
    for (let x = 0; x < width; x++) {
      const gx = Math.min(across - 1, Math.max(0, (x + 0.5) / cell - 0.5));
      const x0 = Math.floor(gx);
      const x1 = Math.min(across - 1, x0 + 1);
      const fx = gx - x0;
      for (let c = 0; c < 3; c++) {
        const grid = paper[c]!;
        const bare = (grid[y0 * across + x0]! * (1 - fx) + grid[y0 * across + x1]! * fx) * (1 - fy) + (grid[y1 * across + x0]! * (1 - fx) + grid[y1 * across + x1]! * fx) * fy;
        const i = (y * width + x) * 4 + c;
        // 0 is black ink and 1 is bare paper. Nearly white becomes white, and ink a little darker.
        const v = Math.min(1, Math.max(0, (data[i]! / bare - 0.12) / 0.76));
        data[i] = 255 * v * v * (3 - 2 * v) * 0.5 + 255 * v * 0.5;
      }
    }
  }
  return pixels;
}
function around(grid: Float32Array, across: number, down: number, reach: number, pick: (near: number[]) => number) {
  return grid.map((_, i) => {
    const near: number[] = [];
    for (let y = Math.max(0, Math.floor(i / across) - reach); y <= Math.min(down - 1, Math.floor(i / across) + reach); y++) {
      for (let x = Math.max(0, (i % across) - reach); x <= Math.min(across - 1, (i % across) + reach); x++) near.push(grid[y * across + x]!);
    }
    return pick(near);
  });
}
