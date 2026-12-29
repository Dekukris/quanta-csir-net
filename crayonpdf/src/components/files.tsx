import { useEffect, useRef, useState } from 'react';
import type { AppError } from '../lib/errors';
import { ACCEPT, sortFiles, type FileKind } from '../lib/files';
import { Button, cx, Glyph, ProblemBox } from './ui';

export function FileButton({ kinds, multiple, onFiles, children, variant, className }: {
  kinds: FileKind[];
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  children: React.ReactNode;
  variant?: 'primary' | 'glass';
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => input.current?.click()}>{children}</Button>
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
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

/** Accept files dropped anywhere in the window. Returns whether files are being dragged over it. */
export function useWindowDrop(onFiles: (files: File[]) => void): boolean {
  const [over, setOver] = useState(false);
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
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
  }, []);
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
  return (
    <div className={cx('glass grid place-items-center gap-4 rounded-[28px] px-6 py-14 text-center sm:py-20')}>
      <FileButton kinds={[kind]} multiple={multiple} onFiles={onFiles} variant="primary" className="min-h-14 px-7 text-lg">
        <Glyph name="plus" /> {title}
      </FileButton>
      <p className="text-muted">
        or drop {multiple ? 'them' : 'it'} anywhere on this page
        {kind === 'image' && <span className="block text-sm">JPG, PNG and WebP</span>}
        {kind === 'office' && <span className="block text-sm">DOC, DOCX, PPT and PPTX</span>}
      </p>
    </div>
  );
}
