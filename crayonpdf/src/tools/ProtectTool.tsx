import { useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { Checkbox, TextField } from '../components/ui';
import { plural } from '../lib/format';
import { MAX_PASSWORD } from '../lib/processors/protect';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function ProtectTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, unlock } = usePdfFiles();
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [visible, setVisible] = useState(false);
  const job = useJob(`${items.map((i) => i.id).join()}|${password}`);

  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose PDFs to lock" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  const tooLong = new TextEncoder().encode(password).length > MAX_PASSWORD;
  const differs = !visible && again !== '' && !password.startsWith(again);
  const reason = batchProblem(items)
    ?? (!password ? 'Choose a password first.' : tooLong ? 'Choose a shorter password.' : !visible && again !== password ? 'Type the password a second time.' : undefined);
  const start = () => job.run('protect', items.map(({ file }) => ({ file, password })));
  const field = { type: visible ? 'text' : 'password', autoComplete: 'new-password', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const;
  return (
    <ToolLayout
      side={
        <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (!reason && job.state.status !== 'running') start(); }}>
          <div className="grid gap-3">
            <TextField label="New password" {...field} value={password} onChange={(e) => setPassword(e.target.value)}
              error={tooLong ? 'That’s longer than a PDF password can be.' : null}
              hint={password && password.length < 8 ? 'Short passwords are easy to guess. Eight letters or more is safer.' : 'Anyone who opens the PDF will be asked for it.'} />
            {!visible && <TextField label="Type it again" {...field} value={again} onChange={(e) => setAgain(e.target.value)} error={differs ? 'This isn’t the same as the first one.' : null} />}
            <Checkbox label="Show password" checked={visible} onChange={setVisible} />
          </div>
          <p className="rounded-xl border border-line bg-solid p-3 text-sm"><b>Keep the password somewhere safe.</b> Without it nobody can open the locked copy, and we can’t get it back for you. Your file and password stay on this device, and the password is never saved.</p>
          <JobPanel job={job} zipName="protected.zip" disabled={!!reason} reason={reason} action={items.length > 1 ? `Lock ${plural(items.length, 'PDF')}` : 'Lock PDF'} onRun={start} />
        </form>
      }
    >
      {intake.problems}
      <FileTabs items={items} onUnlock={unlock} onAdd={intake.add} onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} />
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
