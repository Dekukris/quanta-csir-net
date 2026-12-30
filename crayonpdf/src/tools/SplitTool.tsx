import { useMemo, useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { QualityPicker } from '../components/QualityPicker';
import { leftOver, partColor, SplitPages } from '../components/SplitPages';
import { Button, Checkbox, Choices, Glyph, IconButton, TextField } from '../components/ui';
import { AppError, toAppError } from '../lib/errors';
import { baseName, plural } from '../lib/format';
import { evenParts, togglePage, type PagePart } from '../lib/pageRange';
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
  const [kind, setKind] = useState<SplitMode['kind'] | 'parts'>('ranges');
  /** Page 1 to begin with. The first page tapped takes its place. */
  const [typed, setTyped] = useState<string | null>(null);
  const ranges = typed ?? '1';
  const [chosenParts, setParts] = useState<PagePart[] | null>(null);
  /** The part that tapped pages go to, and whether its first page has been tapped. */
  const [tapping, setTapping] = useState({ part: 0, begun: false });
  const [combine, setCombine] = useState(false);
  const [size, setSize] = useState('2');

  const [quality, setQuality] = useState<Quality>('original');
  const [selected, setSelected] = useState('');

  const item = items.find((i) => i.id === selected) ?? items[0];
  const count = item?.pageCount ?? null;
  const parts = useMemo(() => chosenParts ?? evenParts(count ?? 2, 2), [chosenParts, count]);
  const mode = useMemo<SplitMode>(() => {
    if (kind === 'ranges') return { kind, ranges, combine };
    if (kind === 'parts') return { kind: 'ranges', ranges: parts.map(({ from, to }) => `${from}-${to}`).join(', '), combine: false };
    return kind === 'every' ? { kind, size: Number(size) } : { kind };
  }, [kind, ranges, combine, size, parts]);
  // The same settings apply to every file, so each one has to be able to follow them.
  const { plans, problem } = useMemo(() => {
    const made = new Map<string, SplitPart[]>();
    for (const { id, file, pageCount } of items) {
      if (pageCount === null) continue;
      try {
        const empty = kind === 'parts' ? parts.findIndex(({ from, to }) => !from || !to) : -1;
        if (empty >= 0) throw new AppError('bad-range', `Part ${empty + 1} needs a first and a last page.`, 'Type them, or tap the pages.');
        made.set(id, planSplit(mode, pageCount));
      } catch (error) {
        const { message, hint } = toAppError(error);
        return { plans: made, problem: `${items.length > 1 ? `${file.name}: ` : ''}${message} ${hint}` };
      }
    }
    return { plans: made, problem: null };
  }, [mode, items, kind, parts]);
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

  const pickPage = (page: number) => {
    if (!count) return;
    if (kind === 'ranges') return setTyped(typed === null && page !== 0 ? `${page + 1}` : togglePage(ranges, page, count));
    const { part, begun } = tapping;
    const number = page + 1;
    const from = Number(parts[part]?.from);
    const next = !begun ? { from: `${number}`, to: `${number}` } : number < from ? { from: `${number}`, to: `${from}` } : { from: `${from}`, to: `${number}` };
    setParts(parts.map((old, i) => (i === part ? next : old)));
    // With its last page known, it's the next part's turn.
    setTapping({ part: begun && part < parts.length - 1 ? part + 1 : part, begun: !begun });
  };
  const changeParts = (next: PagePart[], part = 0) => {
    setParts(next);
    setTapping({ part, begun: false });
  };
  const status = kind === 'ranges' ? `Tap the pages you want. ${plural(filesByPage.size, 'page')} chosen.`
    : kind === 'parts' ? `Part ${tapping.part + 1}: tap its ${tapping.begun ? 'last' : 'first'} page.`
    : plural(count ?? 0, 'page');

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
              { value: 'parts', label: 'Cut into parts' },
              { value: 'every', label: 'Every few pages' },
              { value: 'each', label: 'Each page on its own' },
            ]}
          />
          {kind === 'ranges' && (
            <div>
              <TextField label="Pages" value={ranges} onChange={(e) => setTyped(e.target.value)} error={problem} autoComplete="off"
                hint="Tap pages in the window, or type them. For example 1-3, 5, 8-. Each range becomes its own file." />
              <Checkbox label="Put them all in one file" checked={combine} onChange={setCombine} />
            </div>
          )}
          {kind === 'parts' && (
            <div className="grid gap-4">
              {count !== null && count > 1 && (
                <Choices legend="How many parts" value={parts.length} onChange={(n) => changeParts(evenParts(count, n))}
                  options={[2, 3, 4].filter((n) => n <= count).map((n) => ({ value: n, label: `${n}` }))} />
              )}
              <ul className="grid gap-2.5" aria-label="Parts">
                {parts.map((part, i) => {
                  const set = (change: Partial<PagePart>) => setParts(parts.map((old, k) => (k === i ? { ...old, ...change } : old)));
                  const box = (name: 'from' | 'to') => (
                    <input type="text" inputMode="numeric" autoComplete="off" value={part[name]} aria-label={`Part ${i + 1}, ${name === 'from' ? 'first' : 'last'} page`}
                      className="min-h-11 w-full min-w-0 rounded-xl border border-control bg-solid px-2 text-center text-base text-ink"
                      onFocus={() => setTapping({ part: i, begun: false })} onChange={(e) => set({ [name]: e.target.value.replace(/\D/g, '') })} />
                  );
                  return (
                    <li key={i} className="grid grid-cols-[4.5rem_1fr_auto_1fr_2.75rem] items-center gap-2">
                      <button type="button" aria-pressed={tapping.part === i} aria-label={`Part ${i + 1}: choose its pages by tapping`} onClick={() => setTapping({ part: i, begun: false })}
                        className="min-h-11 rounded-xl px-2 text-sm font-semibold text-white outline-offset-2 aria-pressed:ring-3 aria-pressed:ring-(--focus)" style={{ background: partColor(i) }}>Part {i + 1}</button>
                      {box('from')}<span aria-hidden="true">to</span>{box('to')}
                      {parts.length > 1 && <IconButton label={`Remove part ${i + 1}`} onClick={() => changeParts(parts.filter((_, k) => k !== i))}><Glyph name="close" /></IconButton>}
                    </li>
                  );
                })}
              </ul>
              <Button onClick={() => {
                const next = Math.min(Number(parts.at(-1)?.to) + 1 || 1, count ?? 1);
                changeParts([...parts, { from: `${next}`, to: `${count ?? next}` }], parts.length);
              }}><Glyph name="plus" /> Add a part</Button>
              <p aria-live="polite" className={problem ? 'text-sm text-danger' : 'text-sm text-muted'}>
                {problem ?? (count !== null && leftOver(count, filesByPage)) ?? 'Each part becomes its own file.'}
              </p>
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
      {!!count && (
        <SplitPages key={item.id} thumbs={thumbs} doc={item.id} count={count} files={filesByPage} word={kind === 'parts' ? 'Part' : 'File'} status={status}
          onPick={kind === 'ranges' || kind === 'parts' ? pickPage : undefined} />
      )}
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
