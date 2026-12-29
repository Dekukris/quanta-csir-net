import { useState } from 'react';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { Button, Checkbox, ProblemBox, TextField } from '../components/ui';
import { Reader } from '../components/view/Reader';
import { useInitialFiles } from '../lib/useInitialFiles';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';

export default function ViewTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, open, thumbs } = usePdfFiles({ allowRestricted: true });
  const item = items[0];
  const intake = useFileIntake('pdf', (files) => {
    setItems([]);
    add(files.slice(0, 1));
  });
  useInitialFiles(initialFiles, intake.add);
  const reading = !!item && !item.error && item.pageCount !== null;
  // While reading, a dropped file is ignored. Letting the browser have it would leave the page.
  const over = useWindowDrop((files) => !reading && intake.add(files));

  if (reading) return <Reader key={item.id} file={item.file} doc={item.id} thumbs={thumbs} onClose={() => setItems([])} />;
  const needsPassword = item?.error?.code === 'locked' || item?.error?.code === 'password';
  return (
    <div className="grid gap-4">
      {intake.problems}
      {item && !item.error && <p role="status" className="py-16 text-center text-muted">Opening {item.file.name}…</p>}
      {item && needsPassword && <PasswordForm key={item.id} name={item.file.name} wrong={item.error?.code === 'password'} onOpen={(password) => open(item, password)} />}
      {item?.error && !needsPassword && <ProblemBox message={item.error.message} hint={item.error.hint} />}
      {(!item || item.error) && <DropZone kind="pdf" onFiles={intake.add} title={needsPassword ? 'Choose another PDF' : 'Choose a PDF to read'} />}
      <DropOverlay show={over} text="Drop to open" />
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
