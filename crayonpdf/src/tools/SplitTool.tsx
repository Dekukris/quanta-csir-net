import { useMemo, useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { PageThumb } from '../components/PageThumb';
import { QualityPicker } from '../components/QualityPicker';
import { Checkbox, Choices, cx, TextField } from '../components/ui';
import { toAppError } from '../lib/errors';
import { baseName, plural } from '../lib/format';
import { planSplit, type SplitPart } from '../lib/processors/splitPlan';
import type { Quality, SplitMode } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function SplitTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, unlock, thumbs } = usePdfFiles();
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [kind, setKind] = useState<SplitMode['kind']>('ranges');
  const [ranges, setRanges] = useState('1');
  const [combine, setCombine] = useState(false);
  const [size, setSize] = useState('2');

  const [quality, setQuality] = useState<Quality>('original');
  const [selected, setSelected] = useState('');

  const item = items.find((i) => i.id === selected) ?? items[0];
  const count = item?.pageCount ?? null;
  const mode = useMemo<SplitMode>(
    () => (kind === 'ranges' ? { kind, ranges, combine } : kind === 'every' ? { kind, size: Number(size) } : { kind }),
    [kind, ranges, combine, size],
  );
  // The same settings apply to every file, so each one has to be able to follow them.
  const { plans, problem } = useMemo(() => {
    const made = new Map<string, SplitPart[]>();
    for (const { id, file, pageCount } of items) {
      if (pageCount === null) continue;
      try {
        made.set(id, planSplit(mode, pageCount));
      } catch (error) {
        const { message, hint } = toAppError(error);
        return { plans: made, problem: `${items.length > 1 ? `${file.name}: ` : ''}${message} ${hint}` };
      }
    }
    return { plans: made, problem: null };
  }, [mode, items]);
  const total = [...plans.values()].reduce((sum, parts) => sum + parts.length, 0);
  const inputs = `${items.map((i) => i.id).join()}|${JSON.stringify(mode)}|${quality}`;
  const job = useJob(inputs);
  const reason = batchProblem(items);
  const blocked = !!reason || !!problem;
  const payloads = items.map(({ file }) => ({ file, mode, quality }));
  const estimate = useEstimate(inputs, 'split', blocked ? null : payloads);

  // Which output files each page lands in, to label the previews.
  const filesByPage = useMemo(() => {
    const map = new Map<number, number[]>();
    (item ? (plans.get(item.id) ?? []) : []).forEach((part, file) => part.pages.forEach((p) => map.set(p, [...(map.get(p) ?? []), file + 1])));
    return map;
  }, [plans, item]);

  if (!item) {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose PDFs" />
        <DropOverlay show={over} text="Drop to add" />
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
          <QualityPicker value={quality} onChange={setQuality} legend="Picture quality" />
          <JobPanel job={job} estimate={estimate} disabled={blocked} reason={reason}
            zipName={items.length > 1 ? 'split-files.zip' : `${baseName(item.file.name)}-split.zip`}
            action={blocked ? 'Split PDF' : `Make ${plural(total, 'file')}`}
            onRun={() => job.run('split', payloads)} />
        </>
      }
    >
      {intake.problems}
      <FileTabs items={items} onUnlock={unlock} current={item.id} onSelect={setSelected} onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} onAdd={intake.add} />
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
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
