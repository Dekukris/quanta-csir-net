import { useEffect, useRef, useState } from 'react';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { Button, Checkbox, Glyph, ProblemBox, TextField } from '../components/ui';
import { Reader } from '../components/view/Reader';
import { closeDoc, docPassword, findDoc, openDoc, type SavedDoc } from '../lib/desk';
import { isKind } from '../lib/files';
import { tray } from '../lib/store';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';

const read = (id: string) => window.location.replace(`#/view/${id}`);

/** Reads the open PDF with this id. Without one, asks which. */
export default function ViewTool({ doc: id = null }: Pick<ToolProps, 'doc'>) {
  const [found, setFound] = useState<{ id: string; doc: SavedDoc | null } | null>(null);
  const intake = useFileIntake('pdf', (files) => {
    const [front] = files.toReversed().map(openDoc).toReversed();
    read(front!);
  });
  // Files waiting on the home screen.
  useEffect(() => {
    if (id) return;
    const waiting = tray.get().filter((f) => isKind(f, 'pdf'));
    if (tray.get().length) tray.set([]);
    if (waiting.length) intake.add(waiting);
  });
  useEffect(() => {
    if (!id) return;
    let live = true;
    void findDoc(id).then((doc) => live && setFound({ id, doc }));
    return () => {
      live = false;
    };
  }, [id]);

  const here = found?.id === id ? found : null;
  const over = useWindowDrop(intake.add);
  return (
    <>
      {id && here?.doc && <Open key={id} saved={here.doc} />}
      {id && !here && <p role="status" className="py-16 text-center text-muted">Opening…</p>}
      {(!id || (here && !here.doc)) && (
        <div className="grid gap-4">
          <Heading />
          {id && <ProblemBox message="That PDF isn’t open any more." hint="Files are kept for a week, or until you close them. Choose it again to carry on." />}
          {intake.problems}
          <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose PDFs to read" />
        </div>
      )}
      {id && intake.problems}
      <DropOverlay show={over} text="Drop to open" />
    </>
  );
}

const Heading = () => (
  <div>
    <a href="#/" className="inline-flex min-h-11 items-center gap-1.5 pr-3 text-muted hover:text-ink"><Glyph name="back" /> All tools</a>
    <h1 tabIndex={-1} className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">View PDF</h1>
    <p className="mt-1 text-muted">Open as many as you like and switch between them. Nothing is uploaded.</p>
  </div>
);

function Open({ saved: { id, file, page } }: { saved: SavedDoc }) {
  const { items, add, open, thumbs } = usePdfFiles({ allowRestricted: true });
  const item = items[0];
  useEffect(() => add([file]), [add, file]);
  const known = docPassword.get(id);
  const locked = item?.error?.code === 'locked';
  useEffect(() => {
    if (locked && known && item) void open(item, known);
  }, [locked, known, item, open]);

  const ready = !!item && !item.error && item.pageCount !== null;
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (ready && tried.current) docPassword.set(id, tried.current);
  }, [ready, id]);
  if (ready) {
    return <Reader file={item.file} id={id} doc={item.id} start={page} thumbs={thumbs} onClose={() => { window.location.hash = '#/'; }} />;
  }
  const needsPassword = (locked && !known) || item?.error?.code === 'password';
  return (
    <div className="grid gap-4">
      <Heading />
      {(!item || !item.error || (locked && known)) && <p role="status" className="py-16 text-center text-muted">Opening {file.name}…</p>}
      {item && needsPassword && <PasswordForm name={file.name} wrong={item.error?.code === 'password'} onOpen={(password) => { tried.current = password; return open(item, password); }} />}
      {item?.error && !needsPassword && !locked && <ProblemBox message={item.error.message} hint={item.error.hint} />}
      {item?.error && <div><Button onClick={() => { closeDoc(id); window.location.hash = '#/view'; }}>Choose another PDF</Button></div>}
    </div>
  );
}

function PasswordForm({ name, wrong, onOpen }: { name: string; wrong: boolean; onOpen: (password: string) => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [tried, setTried] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="glass grid max-w-xl gap-3 rounded-[28px] p-5 sm:p-7" onSubmit={(e) => {
      e.preventDefault();
      if (!password || busy) return;
      setBusy(true);
      setTried(password);
      void onOpen(password).finally(() => setBusy(false));
    }}>
      <h2 className="text-xl font-bold break-words">“{name}” needs a password</h2>
      <TextField label="Password" type={visible ? 'text' : 'password'} autoFocus autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)}
        error={wrong && !busy && password === tried ? 'That password doesn’t open this file. Check capital letters and spaces.' : null} hint="It stays on this device and is never saved." />
      <Checkbox label="Show password" checked={visible} onChange={setVisible} />
      <Button type="submit" variant="primary" disabled={!password || busy}>{busy ? 'Opening…' : 'Open'}</Button>
    </form>
  );
}
