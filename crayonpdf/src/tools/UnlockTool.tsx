import { useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { ServerNotice } from '../components/ServerNotice';
import { Checkbox, TextField } from '../components/ui';
import { plural } from '../lib/format';
import { HAS_SERVER } from '../lib/history';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function UnlockTool({ initialFiles }: ToolProps) {
  const { items, setItems, add } = usePdfFiles({ wantLocked: true });
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const job = useJob(`${items.map((i) => i.id).join()}|${password}`);
  const tooLong = new TextEncoder().encode(password).length > 127;
  const reason = batchProblem(items) ?? (password ? undefined : 'Type the password first.');
  const start = () => job.run('unlock', items.map(({ file }) => ({ file, password })));

  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        <ServerNotice />
        {intake.problems}
        <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose locked PDFs" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  return (
    <ToolLayout
      side={
        <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (!reason && !tooLong && job.state.status !== 'running') start(); }}>
          <div>
            <TextField label="Password" type={visible ? 'text' : 'password'} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              value={password} onChange={(e) => setPassword(e.target.value)}
              error={tooLong ? 'PDF passwords are never this long.' : null}
              hint={items.length > 1 ? 'Used for all of these files. If their passwords differ, do them one at a time.' : 'The one that opens the file, or its owner password.'} />
            <Checkbox label="Show password" checked={visible} onChange={setVisible} />
          </div>
          <p className="rounded-xl border border-line bg-solid p-3 text-sm">{HAS_SERVER ? 'The password is sent with your file, used once, and never saved.' : 'Your file and password stay on this device, and the password is never saved.'} If you don’t know it, this tool can’t find it out.</p>
          <JobPanel job={job} zipName="unlocked.zip" disabled={!!reason || tooLong} reason={reason} action={items.length > 1 ? `Unlock ${plural(items.length, 'PDF')}` : 'Unlock PDF'} onRun={start} />
        </form>
      }
    >
      <ServerNotice />
      {intake.problems}
      <FileTabs items={items.map((i) => ({ ...i, pageCount: i.pageCount === 0 ? undefined : i.pageCount }))} onAdd={intake.add} addLabel="Add more locked PDFs" onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} />
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
