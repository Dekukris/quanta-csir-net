import { useState } from 'react';
import { FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { QualityPicker } from '../components/QualityPicker';
import { ServerNotice } from '../components/ServerNotice';
import { plural } from '../lib/format';
import type { Quality } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function OfficeToPdfTool({ initialFiles }: ToolProps) {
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
