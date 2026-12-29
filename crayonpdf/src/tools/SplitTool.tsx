import { useMemo, useState } from 'react';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { PageThumb } from '../components/PageThumb';
import { PdfHeader } from '../components/PdfHeader';
import { Checkbox, Choices, cx, TextField } from '../components/ui';
import { toAppError } from '../lib/errors';
import { baseName, plural } from '../lib/format';
import { planSplit } from '../lib/processors/splitPlan';
import type { SplitMode } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function SplitTool({ initialFiles }: ToolProps) {
  const { items, replace, thumbs } = usePdfFiles();
  const intake = useFileIntake('pdf', replace);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [kind, setKind] = useState<SplitMode['kind']>('ranges');
  const [ranges, setRanges] = useState('1');
  const [combine, setCombine] = useState(false);
  const [size, setSize] = useState('2');

  const item = items[0];
  const count = item?.pageCount ?? null;
  const mode = useMemo<SplitMode>(
    () => (kind === 'ranges' ? { kind, ranges, combine } : kind === 'every' ? { kind, size: Number(size) } : { kind }),
    [kind, ranges, combine, size],
  );
  const plan = useMemo(() => {
    if (count === null) return { parts: [], problem: null };
    try {
      return { parts: planSplit(mode, count), problem: null };
    } catch (error) {
      return { parts: [], problem: toAppError(error) };
    }
  }, [mode, count]);
  const job = useJob(`${item?.id}|${JSON.stringify(mode)}`);
  const problem = plan.problem && `${plan.problem.message} ${plan.problem.hint}`;

  // Which output files each page lands in, to label the previews.
  const filesByPage = useMemo(() => {
    const map = new Map<number, number[]>();
    plan.parts.forEach((part, file) => part.pages.forEach((p) => map.set(p, [...(map.get(p) ?? []), file + 1])));
    return map;
  }, [plan]);

  if (!item) {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <DropZone kind="pdf" onFiles={intake.add} title="Choose a PDF" />
        <DropOverlay show={over} text="Drop to open" />
      </div>
    );
  }
  return (
    <ToolLayout
      side={
        <>
          <Choices legend="How to split" stacked value={kind} onChange={setKind}
            options={[
              { value: 'ranges', label: 'Pick pages' },
              { value: 'every', label: 'Every few pages' },
              { value: 'each', label: 'Each page on its own' },
            ]}
          />
          {kind === 'ranges' && (
            <div>
              <TextField label="Pages" value={ranges} onChange={(e) => setRanges(e.target.value)} error={problem} autoComplete="off"
                hint="For example 1-3, 5, 8-. Each range becomes its own file." />
              <Checkbox label="Put them all in one file" checked={combine} onChange={setCombine} />
            </div>
          )}
          {kind === 'every' && (
            <TextField label="Pages in each file" type="number" inputMode="numeric" min={1} value={size} onChange={(e) => setSize(e.target.value)} error={problem} />
          )}
          <JobPanel job={job} zipName={`${baseName(item.file.name)}-split.zip`} disabled={plan.parts.length === 0}
            action={plan.parts.length ? `Make ${plural(plan.parts.length, 'file')}` : 'Split PDF'}
            onRun={() => job.run('split', { file: item.file, mode })} />
        </>
      }
    >
      {intake.problems}
      <PdfHeader item={item} onReplace={intake.add} />
      {count !== null && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3" aria-label="Page previews">
          {Array.from({ length: count }, (_, p) => {
            const files = filesByPage.get(p);
            return (
              <li key={p} className={cx('grid justify-items-center gap-1.5 rounded-2xl border p-2 text-center text-sm', files ? 'border-primary bg-solid' : 'border-line')}>
                <PageThumb thumbs={thumbs} doc={item.id} index={p} className={cx('h-32 w-full', !files && 'opacity-40')} />
                <span>Page {p + 1}</span>
                <span className={cx('text-xs', files ? 'font-semibold' : 'text-muted')}>{files ? `File ${files.join(', ')}` : 'Not used'}</span>
              </li>
            );
          })}
        </ul>
      )}
      <DropOverlay show={over} text="Drop to open" />
    </ToolLayout>
  );
}
