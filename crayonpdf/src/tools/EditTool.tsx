import { lazy, Suspense, useEffect, useState } from 'react';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { isLocked, UnlockHere } from '../components/UnlockHere';
import { Button, ProblemBox } from '../components/ui';
import { read } from '../lib/handover';
import { findDoc } from '../lib/desk';
import { clearDraft, draftFor, loadDrafts, type Draft } from '../lib/draft';
import type { EditPage } from '../lib/edit';
import { useInitialFiles } from '../lib/useInitialFiles';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';

// Not needed until there's a file, so the first screen doesn't wait for it.
const Editor = lazy(() => import('../components/edit/Editor').then((m) => ({ default: m.Editor })));

export default function EditTool({ initialFiles, doc }: ToolProps) {
  const { items, setItems, add, unlock, thumbs } = usePdfFiles();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [extra, setExtra] = useState<File[]>([]);
  /** Earlier changes to the open file, once looked up. */
  const [earlier, setEarlier] = useState<{ id: string; pages: EditPage[] | null; start: number } | null>(null);
  const item = items[0];
  const open = (files: File[]) => {
    setExtra(files.slice(1));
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
    void loadDrafts().then((found) => live && setDrafts(found));
    return () => {
      live = false;
    };
  }, [editing]);

  const count = item && !item.error ? item.pageCount : null;
  const [id, file] = [item?.id, item?.file];
  useEffect(() => {
    if (!id || !file || count === null) return;
    let live = true;
    void Promise.all([draftFor(file, count), doc ? findDoc(doc) : null]).then(([pages, saved]) => live && setEarlier({ id, pages, start: saved?.page ?? 0 }));
    return () => {
      live = false;
    };
  }, [id, file, count, doc]);

  const opening = <p role="status" className="py-16 text-center text-muted">Opening {file?.name}…</p>;
  if (item && count !== null && earlier?.id === item.id) {
    const leave = () => {
      if (doc) window.location.replace(`#/view/${doc}`); // the editor stays as it is, behind the reader
      else setItems([]);
    };
    return (
      <Suspense fallback={opening}>
        <Editor key={item.id} file={item.file} doc={item.id} pageCount={count} thumbs={thumbs} draft={earlier.pages} start={earlier.start} onClose={leave} onOpenAnother={() => setItems([])} />
      </Suspense>
    );
  }
  return (
    <div className="grid gap-4">
      {intake.problems}
      {item && isLocked(item) && <div className="glass max-w-xl rounded-[28px] p-4"><UnlockHere item={item} onUnlock={unlock} /></div>}
      {item?.error && !isLocked(item) && <ProblemBox message={item.error.message} hint={item.error.hint} />}
      {editing ? opening : (
        <>
          {extra.length > 0 && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-control bg-solid p-4">
              <p className="min-w-0 flex-[1_1_14rem]">PDFs are edited one at a time. The others are waiting.</p>
              <Button onClick={() => read(extra)}>Open them</Button>
            </div>
          )}
          {drafts.map((draft) => (
            <section key={draft.key} aria-label="Unfinished edit" className="glass flex flex-wrap items-center gap-3 rounded-[22px] p-4">
              <p className="min-w-0 flex-[1_1_14rem]"><span className="block font-semibold">Carry on where you left off?</span><span className="block truncate text-muted">{draft.file.name}</span></p>
              <Button variant="primary" onClick={() => open([draft.file])}>Carry on</Button>
              <Button onClick={() => void clearDraft(draft.key).then(() => setDrafts((all) => all.filter((d) => d !== draft)))}>Discard</Button>
            </section>
          ))}
          <DropZone kind="pdf" onFiles={intake.add} title="Choose a PDF" />
        </>
      )}
      <DropOverlay show={over} text="Drop to open" />
    </div>
  );
}
