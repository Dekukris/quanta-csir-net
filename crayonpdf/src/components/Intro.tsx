import { HAS_SERVER } from '../lib/history';
import { AnimatePresence, m } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';

const CARDS = [
  { title: 'Your files stay with you', text: HAS_SERVER ? 'Almost every tool runs inside your browser. The few that need a server say so, and delete your file within an hour.' : 'Every tool works on your own device. Your files aren’t uploaded.', color: '#2563c9', art: 'M12 34c0-9 7-15 20-22 13 7 20 13 20 22 0 12-9 18-20 22-11-4-20-10-20-22ZM23 34l7 7 12-14' },
  { title: 'Drop, adjust, download', text: 'Add a file, choose how you want it, and save the result. Drag to reorder whenever order matters.', color: '#15803d', art: 'M32 8v28M21 26l11 11 11-11M10 40v12h44V40' },
  { title: 'One tool leads to the next', text: 'Open a PDF, then edit, compress or merge it without choosing it again. Keep several open and switch between them.', color: '#b85000', art: 'M16 8h22l12 12v36H16zM38 8v12h12M24 32h18M24 42h12' },
];

/** A short welcome. The native dialog element handles focus trapping and the Escape key. */
export default function Intro({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const card = CARDS[step]!;
  const last = step === CARDS.length - 1;
  const finish = () => {
    dialog.current?.close();
    onClose();
  };
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="intro-title" className="glass m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[28px] bg-solid p-7 text-ink">
      <AnimatePresence mode="wait" initial={false}>
        <m.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.16 }} className="min-h-64">
          <svg viewBox="0 0 64 64" className="crayon size-24" style={{ '--crayon': card.color } as React.CSSProperties} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path className="scribble" strokeWidth="8" d="M8 20 23 8 11 35 41 8 12 51 55 12 23 57 57 27 39 57 57 45" />
            <path strokeWidth="3.4" d={card.art} />
          </svg>
          <h2 id="intro-title" className="mt-4 text-2xl font-bold">{card.title}</h2>
          <p className="mt-2 text-lg text-muted">{card.text}</p>
        </m.div>
      </AnimatePresence>
      <p className="mt-4 text-sm text-muted" aria-live="polite">{step + 1} of {CARDS.length}</p>
      <div className="mt-3 flex justify-between gap-3">
        <Button onClick={finish} className={last ? 'invisible' : ''}>Skip</Button>
        <Button variant="primary" onClick={() => (last ? finish() : setStep(step + 1))}>{last ? 'Start' : 'Next'}</Button>
      </div>
    </dialog>
  );
}
