import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Glyph, IconButton } from './ui';

/** The native dialog element handles focus trapping and the Escape key. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby={id} className="glass m-auto max-h-[calc(100dvh-1.5rem)] w-[min(34rem,calc(100vw-1.5rem))] rounded-[28px] bg-solid p-5 text-ink sm:p-7">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 id={id} className="pt-1.5 text-2xl font-bold">{title}</h2>
        <IconButton label="Close" onClick={() => dialog.current?.close()}><Glyph name="close" /></IconButton>
      </div>
      {children}
    </dialog>
  );
}
