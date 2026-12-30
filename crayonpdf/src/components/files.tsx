import { useEffect, useRef, useState } from 'react';
import { inApp, keepChosen } from '../lib/android';
import type { AppError } from '../lib/errors';
import { desk, findDoc, openDoc } from '../lib/desk';
import { ACCEPT, isKind, sortFiles, type FileKind } from '../lib/files';
import { useOnScreen } from '../lib/handover';
import { useStore } from '../lib/store';
import { Button, cx, Glyph, ProblemBox } from './ui';

export function FileButton({ kinds, multiple, onFiles, children, variant, className, bare, disabled }: {
  kinds: FileKind[];
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  children: React.ReactNode;
  variant?: 'primary' | 'glass';
  className?: string;
  /** A plain button, for toolbars. */
  bare?: boolean;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {bare
        ? <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>{children}</button>
        : <Button variant={variant} className={className} disabled={disabled} onClick={() => input.current?.click()}>{children}</Button>}
      <input
        ref={input}
        type="file"
        hidden
        data-testid="file-input"
        multiple={multiple}
        accept={kinds.map((k) => ACCEPT[k]).join(',')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ''; // so choosing the same file again still counts
          if (!files.length) return;
          if (inApp) void keepChosen(files).then((kept) => kept && onFiles(kept));
          else onFiles(files);
        }}
      />
    </>
  );
}

/** Accept files dropped anywhere in the window. Returns whether files are being dragged over it. */
export function useWindowDrop(onFiles: (files: File[]) => void): boolean {
  const [over, setOver] = useState(false);
  const latest = useRef(onFiles);
  const onScreen = useOnScreen();
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    if (!onScreen) return;
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (hasFiles(e) && --depth <= 0) setOver(false);
    };
    const move = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); // otherwise the browser navigates away to the file
      depth = 0;
      setOver(false);
      const files = [...(e.dataTransfer?.files ?? [])];
      if (files.length) latest.current(files);
    };
    const events = { dragenter: enter, dragleave: leave, dragover: move, drop } as const;
    for (const [type, fn] of Object.entries(events)) window.addEventListener(type, fn as EventListener);
    return () => {
      for (const [type, fn] of Object.entries(events)) window.removeEventListener(type, fn as EventListener);
    };
  }, [onScreen]);
  return over;
}

export function DropOverlay({ show, text }: { show: boolean; text: string }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-[28px] border-4 border-dashed border-primary bg-solid/90">
      <p className="font-display text-3xl font-bold">{text}</p>
    </div>
  );
}

/** Checks incoming files and keeps the problems to show. */
export function useFileIntake(kind: FileKind, accept: (files: File[]) => void) {
  const [problems, setProblems] = useState<AppError[]>([]);
  const add = (files: File[]) => {
    const sorted = sortFiles(files, kind);
    setProblems(sorted.problems);
    if (sorted.good.length) accept(sorted.good);
  };
  const list = problems.length > 0 && (
    <div className="grid gap-2">
      {problems.map((p, i) => <ProblemBox key={i} message={p.message} hint={p.hint} />)}
    </div>
  );
  return { add, problems: list };
}

export function DropZone({ kind, multiple, onFiles, title }: {
  kind: FileKind;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  title: string;
}) {
  const pick = (files: File[]) => {
    // A PDF chosen in one tool is on offer in all of them.
    if (kind === 'pdf' && files.length === 1 && files[0]!.size > 0 && isKind(files[0]!, 'pdf')) openDoc(files[0]!);
    onFiles(files);
  };
  return (
    <div className={cx('glass grid place-items-center gap-4 rounded-[28px] px-6 py-14 text-center sm:py-20')}>
      <FileButton kinds={[kind]} multiple={multiple} onFiles={pick} variant="primary" className="min-h-14 px-7 text-lg">
        <Glyph name="plus" /> {title}
      </FileButton>
      <p className="text-muted">
        {!inApp && <>or drop {multiple ? 'them' : 'it'} anywhere on this page</>}
        {kind === 'image' && <span className="block text-sm">JPG, PNG and WebP</span>}
        {kind === 'office' && <span className="block text-sm">DOC, DOCX, PPT and PPTX</span>}
      </p>
      {kind === 'pdf' && <OpenFiles onFiles={onFiles} />}
    </div>
  );
}

/** One tap to use a PDF that's already open. */
function OpenFiles({ onFiles }: { onFiles: (files: File[]) => void }) {
  const all = useStore(desk);
  if (all.length === 0) return null;
  return (
    <div className="grid w-full max-w-xl gap-2">
      <p className="text-sm text-muted">Or use one that’s open</p>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Open files">
        {all.slice(0, 4).map((d) => (
          <li key={d.id} className="max-w-full min-w-0">
            <button type="button" className="flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-line bg-solid px-3.5 hover:bg-tile-hover" onClick={() => void findDoc(d.id).then((doc) => doc && onFiles([doc.file]))}>
              <Glyph name="file" className="size-4 shrink-0" /><span className="truncate">{d.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
