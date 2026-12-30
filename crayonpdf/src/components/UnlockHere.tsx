import { useState } from 'react';
import type { FileItem } from './FileTabs';
import { Button, TextField } from './ui';

export const isLocked = (item: FileItem) => item.error?.code === 'locked' || item.error?.code === 'password';

/** Asks for a file's password right where the file was added, instead of sending people to another tool. */
export function UnlockHere({ item, onUnlock }: { item: FileItem; onUnlock: (item: FileItem, password: string) => Promise<void> }) {
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState('');
  const [busy, setBusy] = useState(false);
  const wrong = item.error?.code === 'password' && !busy && password === tried;
  return (
    <form className="grid gap-2 p-1.5" onSubmit={(e) => {
      e.preventDefault();
      if (!password || busy) return;
      setBusy(true);
      setTried(password);
      void onUnlock(item, password).finally(() => setBusy(false));
    }}>
      <p role="alert" className="text-sm">“{item.file.name}” is password-protected. Type its password to use it here.</p>
      <TextField label="Password" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)}
        error={wrong ? 'That password doesn’t open this file. Check capital letters and spaces.' : null} hint="It stays on this device and is never saved." />
      <Button type="submit" disabled={!password || busy}>{busy ? 'Unlocking…' : 'Unlock and use'}</Button>
    </form>
  );
}
