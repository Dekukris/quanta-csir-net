import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { boxAround, outline, toSvg, type Box, type Shape } from '../../lib/edit';
import type { SavedSignature } from '../../lib/db';
import { toAppError, type AppError } from '../../lib/errors';
import { readPicture } from '../../lib/signature';
import type { Point } from '../../lib/types';
import { FileButton } from '../files';
import { Modal } from '../Modal';
import { Button, Checkbox, Choices, Glyph, IconButton, ProblemBox } from '../ui';

/** A drawing or a picture, with its height as a share of its width. */
export type Signature = { shape: Extract<Shape, { kind: 'ink' | 'image' }>; ratio: number };
const INKS = [{ value: '#171a29', label: 'Black' }, { value: '#1d4fc4', label: 'Blue' }];
const PEN = 3;

export function SignatureDialog({ last, onAdd, onClose }: { last: Signature | null; onAdd: (signature: Signature) => void; onClose: () => void }) {
  const pad = useRef<SVGSVGElement>(null);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [color, setColor] = useState(INKS[1]!.value);
  const [file, setFile] = useState<File | null>(null);
  const [clear, setClear] = useState(true);
  const [picture, setPicture] = useState<{ src: string; ratio: number } | null>(null);
  const [problem, setProblem] = useState<AppError | null>(null);

  useEffect(() => {
    if (!file) return;
    let live = true;
    readPicture(file, clear).then((p) => live && setPicture(p), (error) => {
      if (!live) return;
      setProblem(toAppError(error));
      setFile(null);
    });
    return () => {
      live = false;
    };
  }, [file, clear]);

  // Signatures and initials kept on this device, if asked to.
  const [saved, setSaved] = useState<SavedSignature[]>([]);
  const [keep, setKeep] = useState(false);
  useEffect(() => {
    let live = true;
    void table().then((t) => t.toArray()).then((all) => live && setSaved(all.sort((a, b) => b.savedAt - a.savedAt)), () => {});
    return () => {
      live = false;
    };
  }, []);
  const use = (signature: Signature) => {
    if (keep) void table().then((t) => t.put({ id: crypto.randomUUID(), savedAt: Date.now(), ...signature })).catch((e) => console.info('Signature not kept:', e));
    onAdd(signature);
  };
  const drop = (id: string) => {
    setSaved((all) => all.filter((s) => s.id !== id));
    void table().then((t) => t.delete(id)).catch(() => {});
  };

  const point = (e: { clientX: number; clientY: number }): Point => {
    const box = pad.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStrokes((all) => [...all, [point(e)]]);
  };
  const move = (e: PointerEvent) => {
    if (!e.isPrimary || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
    const points = (events.length ? events : [e]).map(point);
    setStrokes((all) => [...all.slice(0, -1), [...all.at(-1)!, ...points]]);
  };
  const add = () => {
    if (picture) return use({ shape: { kind: 'image', src: picture.src }, ratio: picture.ratio });
    const { w, h, inside } = boxAround(strokes.flat(), 0);
    let used = 0;
    const split = strokes.map((s) => inside.slice(used, (used += s.length)));
    // The pen gets thinner along with the drawing when it lands on the page.
    use({ shape: { kind: 'ink', color, width: Math.max(0.8, (PEN * SIGNATURE_WIDTH) / Math.max(w, 1)), strokes: split }, ratio: h / Math.max(w, 1) });
  };

  return (
    <Modal title="Add your signature" onClose={onClose}>
      <div className="grid gap-4">
        {saved.length > 0 && !file && (
          <ul aria-label="Kept on this device" className="flex gap-2 overflow-x-auto pb-1">
            {saved.map((s, i) => (
              <li key={s.id} className="flex shrink-0 items-center rounded-2xl border border-control bg-white text-[#171a29]">
                <button type="button" aria-label={`Use signature ${i + 1}`} className="grid h-18 w-32 place-items-center rounded-2xl p-2" onClick={() => onAdd({ shape: s.shape, ratio: s.ratio })}><Mini signature={s} /></button>
                <IconButton label={`Delete signature ${i + 1}`} className="text-[#464c64] hover:bg-black/5 hover:text-black" onClick={() => drop(s.id)}><Glyph name="trash" /></IconButton>
              </li>
            ))}
          </ul>
        )}
        {problem && <ProblemBox message={problem.message} hint={problem.hint} />}
        {file ? (
          <>
            <div className="grid min-h-44 place-items-center rounded-2xl border border-control bg-white p-3">
              {picture && <img src={picture.src} alt="Your signature" className="max-h-44 max-w-full" />}
            </div>
            <Checkbox label="Remove the paper" hint="Makes the background see-through. Turn off for logos and stamps." checked={clear} onChange={setClear} />
            <Button onClick={() => { setFile(null); setPicture(null); }}>Draw it instead</Button>
          </>
        ) : (
          <>
            <Choices legend="Ink" options={INKS} value={color} onChange={setColor} />
            <div>
              <svg ref={pad} role="img" aria-label={strokes.length ? 'Your drawn signature' : 'Empty signature pad'} data-testid="signature-pad" onPointerDown={down} onPointerMove={move}
                className="h-52 w-full cursor-crosshair touch-none rounded-2xl border border-control bg-white">
                <line x1="8%" x2="92%" y1="76%" y2="76%" stroke="#6b738f" strokeDasharray="4 5" />
                {strokes.map((stroke, i) => (
                  <path key={i} d={toSvg(outline({ x: 0, y: 0, w: 1, h: 1, angle: 0, kind: 'ink', color, width: PEN, strokes: [stroke] } satisfies Box & Shape))}
                    fill="none" stroke={color} strokeWidth={PEN} strokeLinecap="round" strokeLinejoin="round" />
                ))}
              </svg>
              <p className="mt-1.5 text-sm text-muted">Sign above the line with a finger, pen or mouse.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button className="flex-1" disabled={strokes.length === 0} onClick={() => setStrokes([])}>Clear</Button>
              <FileButton kinds={['image']} className="flex-1" onFiles={([f]) => { setProblem(null); setFile(f!); }}>Use a picture</FileButton>
            </div>
          </>
        )}
        <Checkbox label="Keep it on this device" hint="For next time. Leave off on a shared phone or computer. You can keep your initials too." checked={keep} onChange={setKeep} />
        <Button variant="primary" disabled={file ? !picture : strokes.length === 0} onClick={add}>Add to page</Button>
        {last && !file && strokes.length === 0 && <Button onClick={() => onAdd(last)}>Use the last one again</Button>}
        <p className="text-sm text-muted">This puts your signature on the page as a drawing. It isn’t a certified digital signature.</p>
      </div>
    </Modal>
  );
}
const table = async () => (await import('../../lib/db')).db.signatures;
function Mini({ signature: { shape, ratio } }: { signature: Signature }) {
  if (shape.kind === 'image') return <img src={shape.src} alt="" className="max-h-full max-w-full" />;
  const m = shape.width;
  const h = Math.max(1, SIGNATURE_WIDTH * ratio);
  return (
    <svg viewBox={`${-m} ${-m} ${SIGNATURE_WIDTH + 2 * m} ${h + 2 * m}`} className="size-full" aria-hidden="true">
      <path d={toSvg(outline({ x: 0, y: 0, w: SIGNATURE_WIDTH, h, angle: 0, ...shape }))} fill="none" stroke={shape.color} strokeWidth={m} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** How wide a new signature is on the page, in points. */
export const SIGNATURE_WIDTH = 160;
