import { useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { SizeField, sizeInBytes, type SizeInput } from '../components/SizeField';
import { Choices } from '../components/ui';
import { formatBytes, plural } from '../lib/format';
import type { CompressMode } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

type Level = 'high' | 'medium' | 'low' | 'target';
const HINTS: Record<Exclude<Level, 'target'>, string> = {
  high: 'Slightly smaller. Pictures stay print-ready.',
  medium: 'Much smaller, and still clear on screen.',
  low: 'Smallest. Pictures lose visible detail.',
};

export default function CompressTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, unlock } = usePdfFiles();
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [level, setLevel] = useState<Level>('medium');
  const [target, setTarget] = useState<SizeInput>({ text: '500', unit: 'KB' });

  const mode: CompressMode = level === 'target' ? { kind: 'target', bytes: sizeInBytes(target) } : { kind: 'preset', quality: level };
  const inputs = `${items.map((i) => i.id).join()}|${JSON.stringify(mode)}`;
  const job = useJob(inputs);
  const reason = batchProblem(items) ?? (mode.kind === 'target' && !mode.bytes ? 'Enter a target size first.' : undefined);
  const payloads = items.map(({ file }) => ({ file, mode }));
  const estimate = useEstimate(inputs, 'compress', reason || mode.kind === 'target' ? null : payloads);

  if (items.length === 0) {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose PDFs" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  const before = items.reduce((sum, i) => sum + i.file.size, 0);
  return (
    <ToolLayout
      side={
        <>
          <div>
            <Choices legend="Compression" stacked value={level} onChange={setLevel}
              options={[
                { value: 'high', label: 'Low' },
                { value: 'medium', label: 'Recommended' },
                { value: 'low', label: 'Extreme' },
                { value: 'target', label: 'Target size' },
              ]}
            />
            {level !== 'target' && <p className="mt-2 text-sm text-muted">{HINTS[level]} Text always stays sharp.</p>}
          </div>
          {level === 'target' && (
            <div>
              <SizeField label={items.length > 1 ? 'Largest size for each file' : 'Largest size'} value={target} onChange={setTarget} />
              <p className="text-sm text-muted">You get the best picture quality that fits.</p>
            </div>
          )}
          <JobPanel job={job} zipName="compressed.zip" estimate={estimate} before={before} disabled={!!reason} reason={reason}
            action={`Compress ${items.length > 1 ? plural(items.length, 'PDF') : 'PDF'}`}
            onRun={() => job.run('compress', payloads)} />
        </>
      }
    >
      {intake.problems}
      <FileTabs items={items} onUnlock={unlock} onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} onAdd={intake.add} />
      {items.length > 1 && <p className="text-muted">{formatBytes(before)} in total</p>}
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
