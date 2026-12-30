import { useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { ServerNotice } from '../components/ServerNotice';
import { Choices } from '../components/ui';
import { plural } from '../lib/format';
import type { OfficeFormat } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function PdfToOfficeTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, unlock } = usePdfFiles();
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [format, setFormat] = useState<OfficeFormat>('docx');
  const job = useJob(`${items.map((i) => i.id).join()}|${format}`);
  const reason = batchProblem(items);

  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        <ServerNotice />
        {intake.problems}
        <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose PDFs" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  const kind = format === 'docx' ? 'Word' : 'PowerPoint';
  return (
    <ToolLayout
      side={
        <>
          <Choices legend="Convert to" value={format} onChange={setFormat} options={[{ value: 'docx', label: 'Word' }, { value: 'pptx', label: 'PowerPoint' }]} />
          <p className="rounded-xl border border-line bg-solid p-3 text-sm">
            <span className="font-semibold">Best effort.</span> You can edit the text, but it arrives in separate text boxes and the layout may shift. Lines, charts and photos become one picture behind it. Scanned pages stay pictures.
          </p>
          <JobPanel job={job} zipName={`pdf-to-${kind.toLowerCase()}.zip`} disabled={!!reason} reason={reason}
            action={items.length > 1 ? `Make ${plural(items.length, `${kind} file`)}` : `Make ${kind} file`}
            onRun={() => job.run('pdfToOffice', items.map(({ file }) => ({ file, format })))} />
        </>
      }
    >
      <ServerNotice />
      {intake.problems}
      <FileTabs items={items} onUnlock={unlock} onAdd={intake.add} onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} />
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
