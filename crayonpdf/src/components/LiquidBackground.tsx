import { useEffect, useRef } from 'react';
import { isFinished } from '../lib/history';
import { queue } from '../lib/queue';
import { theme, useStore } from '../lib/store';

const [WIDTH, HEIGHT] = [40, 40];
const FRAME_MS = 1000 / 24;
/** Each colour flows on a path of its own: how fast, how far, from where, and how big. */
const FLOWS = [
  { speed: 0.11, turn: 0, x: 0.18, y: 0.12, size: 0.34 },
  { speed: 0.09, turn: 1.7, x: 0.85, y: 0.2, size: 0.38 },
  { speed: 0.13, turn: 3.1, x: 0.2, y: 0.85, size: 0.34 },
  { speed: 0.1, turn: 4.4, x: 0.85, y: 0.85, size: 0.34 },
  { speed: 0.15, turn: 5.6, x: 0.5, y: 0.5, size: 0.26 },
];

/**
 * Colours that run into each other like ink in water. Drawn very small and stretched, which costs next to nothing and
 * is what makes it soft. Every pixel is a mix of the theme's own colours, so text stays as readable as on any of them.
 */
export function LiquidBackground() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useStore(theme);
  useEffect(() => {
    const ctx = canvas.current!.getContext('2d', { alpha: false })!;
    const image = ctx.createImageData(WIDTH, HEIGHT);
    image.data.fill(255);
    const style = getComputedStyle(document.documentElement);
    const color = (name: string) => [1, 3, 5].map((i) => parseInt(style.getPropertyValue(name).trim().slice(i, i + 2), 16));
    const base = color('--base');
    const colors = FLOWS.map((_, i) => color(`--blob-${i + 1}`));

    const paint = (t: number) => {
      const drops = FLOWS.map(({ speed, turn, x, y, size }) => ({
        x: x + 0.3 * Math.sin(t * speed * 2 + turn), y: y + 0.28 * Math.cos(t * speed * 1.6 + turn * 1.3), size: size * (1 + 0.22 * Math.sin(t * speed * 2.3 + turn)),
      }));
      let i = 0;
      for (let row = 0; row < HEIGHT; row++) {
        for (let col = 0; col < WIDTH; col++) {
          const [px, py] = [col / (WIDTH - 1), row / (HEIGHT - 1)];
          // Bending the plane first gives the edges their swirl.
          const u = px + 0.09 * Math.sin(py * 5 + t * 0.35) + 0.04 * Math.sin(py * 11 - t * 0.5);
          const v = py + 0.09 * Math.cos(px * 5 - t * 0.3) + 0.04 * Math.cos(px * 10 + t * 0.45);
          let [r, g, b, total] = [base[0]! * 0.12, base[1]! * 0.12, base[2]! * 0.12, 0.12];
          for (let d = 0; d < drops.length; d++) {
            const { x, y, size } = drops[d]!;
            const weight = Math.exp(-((u - x) ** 2 + (v - y) ** 2) / (size * size));
            const c = colors[d]!;
            r += c[0]! * weight;
            g += c[1]! * weight;
            b += c[2]! * weight;
            total += weight;
          }
          image.data[i] = r / total;
          image.data[i + 1] = g / total;
          image.data[i + 2] = b / total;
          i += 4;
        }
      }
      ctx.putImageData(image, 0, 0);
    };

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let [frame, last, t] = [0, 0, 20];
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (now - last < FRAME_MS - 2) return;
      // Nothing moves behind a reader or editor, or while the device is busy with a file.
      const covered = document.documentElement.classList.contains('reading') || queue.get().some((j) => !isFinished(j));
      if (!covered) {
        t += Math.min(0.1, (now - last) / 1000);
        paint(t);
      }
      last = now;
    };
    const start = () => {
      cancelAnimationFrame(frame);
      paint(t);
      if (!still.matches) frame = requestAnimationFrame(step);
    };
    start();
    still.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(frame);
      still.removeEventListener('change', start);
    };
  }, [current]);
  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} className="wash" aria-hidden="true" />;
}
