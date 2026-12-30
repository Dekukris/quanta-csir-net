import { useMemo, useState } from 'react';
import { batchProblem, FileTabs } from '../components/FileTabs';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { PageThumb } from '../components/PageThumb';
import { QualityPicker } from '../components/QualityPicker';
import { Choices, cx, Slider, TextField } from '../components/ui';
import { toAppError } from '../lib/errors';
import { baseName, plural } from '../lib/format';
import { parseRanges, rangeToIndices } from '../lib/pageRange';
import { EXPORT, matchExport } from '../lib/quality';
import type { Dpi } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import { DPI_HINT, DPI_OPTIONS, formatQuality } from './options';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function PdfToJpgTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, unlock, thumbs } = usePdfFiles({ allowRestricted: true });
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [dpi, setDpi] = useState<Dpi>(150);
  const [quality, setQuality] = useState(85);
  const [pages, setPages] = useState('');

  const [selected, setSelected] = useState('');

  const item = items.find((i) => i.id === selected) ?? items[0];
  const count = item?.pageCount ?? null;
  // The same settings apply to every file, so each one has to have the pages asked for.
  const { chosen, problem } = useMemo(() => {
    const made = new Map<string, Set<number>>();
    for (const { id, file, pageCount } of items) {
      if (pageCount === null) continue;
      try {
        const wanted = pages.trim() ? parseRanges(pages, pageCount).flatMap(rangeToIndices) : Array.from({ length: pageCount }, (_, i) => i);
        made.set(id, new Set(wanted));
      } catch (error) {
        const { message, hint } = toAppError(error);
        return { chosen: made, problem: `${items.length > 1 ? `${file.name}: ` : ''}${message} ${hint}` };
      }
    }
    return { chosen: made, problem: null };
  }, [pages, items]);
  const total = [...chosen.values()].reduce((sum, set) => sum + set.size, 0);
  const options = { dpi, quality, pages };
  const inputs = `${items.map((i) => i.id).join()}|${JSON.stringify(options)}`;
  const job = useJob(inputs);
  const reason = batchProblem(items);
  const blocked = !!reason || !!problem;
  const payloads = items.map(({ file }) => ({ file, options }));
  const estimate = useEstimate(inputs, 'pdfToImages', blocked ? null : payloads);

  if (!item) {
    return (
      <div className="grid gap-4">
        {intake.problems}
        <DropZone kind="pdf" multiple onFiles={intake.add} title="Choose PDFs" />
        <DropOverlay show={over} text="Drop to add" />
      </div>
    );
  }
  const used = (p: number) => chosen.get(item.id)?.has(p) ?? false;
  return (
    <ToolLayout
      side={
        <>
          <QualityPicker value={matchExport(dpi, quality)} onChange={(q) => { setDpi(EXPORT[q].dpi); setQuality(EXPORT[q].quality); }}
            hint="Sets the DPI and image quality below." />
          <div>
            <Choices legend="DPI" value={dpi} onChange={setDpi} options={DPI_OPTIONS} />
            <p className="mt-2 text-sm text-muted">{DPI_HINT[dpi]}</p>
          </div>
          <Slider label="Image quality" min={10} max={100} value={quality} onChange={setQuality} format={formatQuality} />
          <TextField label="Pages" placeholder="All pages" value={pages} onChange={(e) => setPages(e.target.value)} error={problem} autoComplete="off"
            hint="Leave empty for all, or type 1-3, 5" />
          <JobPanel job={job} estimate={estimate} disabled={blocked} reason={reason}
            zipName={items.length > 1 ? 'pdf-to-jpg.zip' : `${baseName(item.file.name)}-jpg.zip`}
            action={blocked ? 'Make JPGs' : `Make ${plural(total, 'JPG')}`}
            onRun={() => job.run('pdfToImages', payloads)} />
        </>
      }
    >
      {intake.problems}
      <FileTabs items={items} onUnlock={unlock} current={item.id} onSelect={setSelected} onRemove={(id) => setItems((all) => all.filter((i) => i.id !== id))} onAdd={intake.add} />
      {count !== null && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3" aria-label="Page previews">
          {Array.from({ length: count }, (_, p) => (
            <li key={p} className={cx('grid justify-items-center gap-1.5 rounded-2xl border p-2 text-sm', used(p) ? 'border-primary bg-solid' : 'border-line')}>
              <PageThumb thumbs={thumbs} doc={item.id} index={p} className={cx('h-32 w-full', !used(p) && 'opacity-40')} />
              <span>Page {p + 1}{!used(p) && <span className="sr-only">, not used</span>}</span>
            </li>
          ))}
        </ul>
      )}
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}
