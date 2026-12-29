import { useMemo, useState } from 'react';
import { DropOverlay, DropZone, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { PageThumb } from '../components/PageThumb';
import { PdfHeader } from '../components/PdfHeader';
import { Choices, cx, Slider, TextField } from '../components/ui';
import { toAppError } from '../lib/errors';
import { baseName, plural } from '../lib/format';
import { parseRanges, rangeToIndices } from '../lib/pageRange';
import type { Dpi } from '../lib/types';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useJob } from '../lib/useJob';
import { usePdfFiles } from '../lib/usePdfFiles';
import { DPI_HINT, DPI_OPTIONS, formatQuality } from './options';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function PdfToJpgTool({ initialFiles }: ToolProps) {
  const { items, replace, thumbs } = usePdfFiles({ allowRestricted: true });
  const intake = useFileIntake('pdf', replace);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [dpi, setDpi] = useState<Dpi>(150);
  const [quality, setQuality] = useState(85);
  const [pages, setPages] = useState('');

  const item = items[0];
  const count = item?.pageCount ?? null;
  const chosen = useMemo(() => {
    if (count === null) return { set: new Set<number>(), problem: null };
    if (!pages.trim()) return { set: new Set(Array.from({ length: count }, (_, i) => i)), problem: null };
    try {
      return { set: new Set(parseRanges(pages, count).flatMap(rangeToIndices)), problem: null };
    } catch (error) {
      const { message, hint } = toAppError(error);
      return { set: new Set<number>(), problem: `${message} ${hint}` };
    }
  }, [pages, count]);
  const options = { dpi, quality, pages };
  const job = useJob(`${item?.id}|${JSON.stringify(options)}`);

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
          <div>
            <Choices legend="DPI" value={dpi} onChange={setDpi} options={DPI_OPTIONS} />
            <p className="mt-2 text-sm text-muted">{DPI_HINT[dpi]}</p>
          </div>
          <Slider label="Image quality" min={10} max={100} value={quality} onChange={setQuality} format={formatQuality} />
          <TextField label="Pages" placeholder="All pages" value={pages} onChange={(e) => setPages(e.target.value)} error={chosen.problem} autoComplete="off"
            hint="Leave empty for all, or type 1-3, 5" />
          <JobPanel job={job} zipName={`${baseName(item.file.name)}-jpg.zip`} disabled={chosen.set.size === 0}
            action={chosen.set.size ? `Make ${plural(chosen.set.size, 'JPG')}` : 'Make JPGs'}
            onRun={() => job.run('pdfToImages', { file: item.file, options })} />
        </>
      }
    >
      {intake.problems}
      <PdfHeader item={item} onReplace={intake.add} />
      {count !== null && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-3" aria-label="Page previews">
          {Array.from({ length: count }, (_, p) => (
            <li key={p} className={cx('grid justify-items-center gap-1.5 rounded-2xl border p-2 text-sm', chosen.set.has(p) ? 'border-primary bg-solid' : 'border-line')}>
              <PageThumb thumbs={thumbs} doc={item.id} index={p} className={cx('h-32 w-full', !chosen.set.has(p) && 'opacity-40')} />
              <span>Page {p + 1}{!chosen.set.has(p) && <span className="sr-only">, not used</span>}</span>
            </li>
          ))}
        </ul>
      )}
      <DropOverlay show={over} text="Drop to open" />
    </ToolLayout>
  );
}
