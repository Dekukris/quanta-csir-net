import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Point, Quad } from '../lib/types';
import { useObjectUrl } from './ImagePreview';
import { Button } from './ui';

const NAMES = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];
const FULL: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const percent = (v: number) => `${Math.round(v * 100)}%`;

/** Adjust the crop by dragging its corners, or with the arrow keys once a corner is focused. */
export function CornerEditor({ file, quad, onSave, onClose }: { file: File; quad: Quad; onSave: (quad: Quad) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const url = useObjectUrl(file);
  const [corners, setCorners] = useState<Quad>(() => quad.map((p) => ({ x: clamp(p.x), y: clamp(p.y) })) as Quad);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const move = (index: number, to: Point) => setCorners((old) => old.map((p, i) => (i === index ? { x: clamp(to.x), y: clamp(to.y) } : p)) as Quad);
  const onDrag = (index: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = frame.current!.getBoundingClientRect();
    move(index, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
  };
  const onKey = (index: number) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    move(index, { x: corners[index]!.x + by[0]!, y: corners[index]!.y + by[1]! });
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="corner-title" className="glass m-auto max-h-[calc(100dvh-1rem)] w-[min(44rem,calc(100vw-1rem))] rounded-[28px] bg-solid p-5 text-ink">
      <h2 id="corner-title" className="text-xl font-bold">Adjust the edges</h2>
      <p className="mt-1 text-sm text-muted">Drag each corner onto a corner of the page, or use the arrow keys.</p>
      <div className="mt-5 grid place-items-center px-5">
        <div ref={frame} className="relative w-fit select-none">
          <img src={url} alt="Your photo" draggable={false} className="block max-h-[58dvh] max-w-full rounded-md" />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
            <path d={`M0 0H100V100H0Z M${corners.map((p) => `${p.x * 100} ${p.y * 100}`).join('L')}Z`} fillRule="evenodd" fill="rgb(10 14 30 / 0.55)" />
            <polygon points={corners.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill="none" stroke="#ffd23f" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          </svg>
          {corners.map((p, i) => (
            <button
              key={i}
              type="button"
              aria-label={`${NAMES[i]} corner, ${percent(p.x)} across, ${percent(p.y)} down`}
              className="absolute grid size-11 -translate-1/2 cursor-move touch-none place-items-center rounded-full"
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={onDrag(i)}
              onKeyDown={onKey(i)}
            >
              <span className="size-6 rounded-full border-4 border-[#171a29] bg-[#ffd23f] ring-2 ring-white" />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button className="mr-auto" onClick={() => setCorners(FULL)}>Use whole photo</Button>
        <Button onClick={() => dialog.current?.close()}>Cancel</Button>
        <Button variant="primary" onClick={() => { onSave(corners); dialog.current?.close(); }}>Apply</Button>
      </div>
    </dialog>
  );
}
