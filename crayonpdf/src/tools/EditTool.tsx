import { lazy, Suspense, useEffect, useState } from 'react';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { Button, ProblemBox } from '../components/ui';
import { clearDraft, loadDraft, type Draft } from '../lib/draft';
import { useInitialFiles } from '../lib/useInitialFiles';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';

// Not needed until there's a file, so the first screen doesn't wait for it.
const Editor = lazy(() => import('../components/edit/Editor').then((m) => ({ default: m.Editor })));

export default function EditTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, thumbs } = usePdfFiles();
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The draft being carried on with, once chosen. */
  const [resumed, setResumed] = useState<Draft | null>(null);
  const [extra, setExtra] = useState(false);
  const item = items[0];
  const open = (files: File[]) => {
    setResumed(null);
    setExtra(files.length > 1);
    setItems([]);
    add(files.slice(0, 1));
  };
  const intake = useFileIntake('pdf', open);
  useInitialFiles(initialFiles, intake.add);
  const editing = !!item && !item.error;
  // While editing, a dropped file is ignored. Letting the browser have it would leave the page.
  const over = useWindowDrop((files) => !editing && intake.add(files));
  useEffect(() => {
    if (editing) return;
    let live = true;
    void loadDraft().then((found) => live && setDraft(found));
    return () => {
      live = false;
    };
  }, [editing]);

  if (item && !item.error && item.pageCount !== null) {
    const pages = resumed?.file === item.file && resumed.pages.every((p) => p.src < item.pageCount!) ? resumed.pages : null;
    return (
      <div className="grid gap-4">
        {extra && <p role="status" className="rounded-2xl border border-control bg-solid p-4">Only one PDF can be edited at a time, so this is the first. To put several together, use Merge PDF.</p>}
        <Suspense fallback={<p role="status" className="py-16 text-center text-muted">Opening {item.file.name}…</p>}>
          <Editor key={item.id} file={item.file} doc={item.id} pageCount={item.pageCount} thumbs={thumbs} draft={pages} onClose={() => { setItems([]); setExtra(false); }} />
        </Suspense>
        <DropOverlay show={over} text="Close this PDF first" />
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      {intake.problems}
      {item?.error && <ProblemBox message={item.error.message} hint={item.error.hint} />}
      {editing ? <p role="status" className="py-16 text-center text-muted">Opening {item.file.name}…</p> : (
        <>
          {draft && (
            <section aria-label="Unfinished edit" className="glass flex flex-wrap items-center gap-3 rounded-[22px] p-4">
              <p className="min-w-0 flex-[1_1_14rem]"><span className="block font-semibold">Carry on where you left off?</span><span className="block truncate text-muted">{draft.file.name}</span></p>
              <Button variant="primary" onClick={() => { setResumed(draft); setExtra(false); setItems([]); add([draft.file]); }}>Carry on</Button>
              <Button onClick={() => void clearDraft().then(() => setDraft(null))}>Discard</Button>
            </section>
          )}
          <DropZone kind="pdf" onFiles={intake.add} title="Choose a PDF" />
        </>
      )}
      <DropOverlay show={over} text="Drop to open" />
    </div>
  );
}
