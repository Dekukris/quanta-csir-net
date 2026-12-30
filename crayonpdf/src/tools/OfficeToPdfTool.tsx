import { useState } from 'react';
import { Button } from '../components/ui';
import { inApp, openInBrowser, WEBSITE } from '../lib/android';
import { FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { QualityPicker } from '../components/QualityPicker';
import { ServerNotice } from '../components/ServerNotice';
import { plural } from '../lib/format';
import { HAS_SERVER } from '../lib/history';
import type { Quality } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function OfficeToPdfTool(props: ToolProps) {
  return inApp ? <InBrowser /> : <Converter {...props} />;
}

/** The converter runs on several threads, which Android only allows in a real browser. */
function InBrowser() {
  return (
    <div className="glass grid max-w-xl gap-3 rounded-[28px] p-6">
      <h2 className="text-xl font-bold">This tool opens in your browser</h2>
      <p>Its converter needs more than Android gives an app like this one. In your browser it works the same way: your file still stays on your phone.</p>
      <p className="text-muted">Choose your file again there. The first time, it downloads a converter of about 64 MB, so Wi-Fi is best.</p>
      <Button variant="primary" className="min-h-14 text-lg" onClick={() => openInBrowser(`${WEBSITE}#/office-to-pdf`)}>Open in browser</Button>
    </div>
  );
}

function Converter({ initialFiles }: ToolProps) {
  const [items, setItems] = useState<{ id: string; file: File }[]>([]);
  const intake = useFileIntake('office', (files) => setItems((old) => [...old, ...files.map((file) => ({ id: crypto.randomUUID(), file }))]));
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [quality, setQuality] = useState<Quality>('high');
  const job = useJob(`${items.map((i) => i.id).join()}|${quality}`);

  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        <ServerNotice />
        {intake.problems}
        <DropZone kind="office" multiple onFiles={intake.add} title="Choose files" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  return (
    <ToolLayout
      side={
        <>
          <QualityPicker value={quality} onChange={setQuality} legend="Picture quality" />
          {!HAS_SERVER && <p className="rounded-xl border border-line bg-solid p-3 text-sm"><span className="font-semibold">First time only:</span> this downloads a converter of about 64 MB, so Wi-Fi is best. After that it works offline. It needs about 1 GB of free memory, so older phones may struggle.</p>}
          <JobPanel job={job} zipName="office-to-pdf.zip"
            action={items.length > 1 ? `Make ${plural(items.length, 'PDF')}` : 'Make PDF'}
            onRun={() => job.run('officeToPdf', items.map(({ file }) => ({ file, quality })))} />
        </>
      }
    >
      <ServerNotice />
      {intake.problems}
      <FileTabs items={items} kind="office" addLabel="Add more files" onAdd={intake.add} onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} />
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
