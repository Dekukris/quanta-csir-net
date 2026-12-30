import { useState } from 'react';
import { DropOverlay, DropZone, FileButton, useFileIntake, useWindowDrop } from '../components/files';
import { JobPanel } from '../components/JobPanel';
import { PageThumb } from '../components/PageThumb';
import { QualityPicker } from '../components/QualityPicker';
import { SortableList } from '../components/SortableList';
import { isLocked, UnlockHere } from '../components/UnlockHere';
import { cx, Glyph } from '../components/ui';
import { formatBytes, plural } from '../lib/format';
import type { Quality } from '../lib/types';
import type { Thumbnailer } from '../lib/thumbs';
import { useInitialFiles } from '../lib/useInitialFiles';
import { useEstimate, useJob } from '../lib/useJob';
import { usePdfFiles, type PdfItem } from '../lib/usePdfFiles';
import type { ToolProps } from './registry';
import { ToolLayout } from './ToolLayout';

export default function MergeTool({ initialFiles }: ToolProps) {
  const { items, setItems, add, unlock, thumbs } = usePdfFiles();
  const intake = useFileIntake('pdf', add);
  useInitialFiles(initialFiles, intake.add);
  const over = useWindowDrop(intake.add);
  const [quality, setQuality] = useState<Quality>('original');
  const inputs = `${items.map((i) => `${i.id}:${i.skip.join()}`).join('|')}|${quality}`;
  const job = useJob(inputs);

  const togglePage = (id: string, page: number) =>
    setItems((all) =>
      all.map((i) =>
        i.id !== id ? i : { ...i, skip: i.skip.includes(page) ? i.skip.filter((p) => p !== page) : [...i.skip, page].sort((a, b) => a - b) },
      ),
    );

  const pages = items.reduce((sum, i) => sum + (i.pageCount ?? 0) - i.skip.length, 0);
  const broken = items.some((i) => i.error);
  const opening = items.some((i) => !i.error && i.pageCount === null);
  const reason = broken
    ? 'Remove the file marked in red to continue.'
    : opening
      ? 'Opening your files…'
      : items.length < 2
        ? 'Add at least one more PDF.'
        : pages === 0
          ? 'Put back at least one page.'
          : undefined;

  const payload = { items: items.map(({ file, skip }) => ({ file, skip })), quality };
  const estimate = useEstimate(inputs, 'merge', reason ? null : [payload]);

  if (items.length === 0) {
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
          <p className="text-muted">
            <span className="block font-display text-2xl font-bold text-ink">{plural(pages, 'page')}</span>
            from {plural(items.length, 'file')}
          </p>
          <QualityPicker value={quality} onChange={setQuality} legend="Picture quality" />
          <JobPanel job={job} estimate={estimate} action="Merge PDFs" disabled={!!reason} reason={reason} zipName="merged.zip"
            onRun={() => job.run('merge', [payload])} />
        </>
      }
    >
      {intake.problems}
      <SortableList
        items={items}
        onChange={setItems}
        renderDetails={(item) =>
          item.error ? (
            isLocked(item) ? 'Locked' : <span role="alert" className="text-danger">{item.error.message} {item.error.hint}</span>
          ) : (
            <>{item.pageCount === null ? 'Opening…' : plural(item.pageCount - item.skip.length, 'page')} · {formatBytes(item.file.size)}</>
          )
        }
        renderBelow={(item) => isLocked(item) ? <UnlockHere item={item} onUnlock={unlock} /> : item.pageCount !== null && <PageStrip item={item} thumbs={thumbs} onToggle={(p) => togglePage(item.id, p)} />}
      />
      <FileButton kinds={['pdf']} multiple onFiles={intake.add}><Glyph name="plus" /> Add more PDFs</FileButton>
      <DropOverlay show={over} text="Drop to add" />
    </ToolLayout>
  );
}

function PageStrip({ item, thumbs, onToggle }: { item: PdfItem; thumbs: Thumbnailer; onToggle: (page: number) => void }) {
  return (
    <>
      <p className="px-3 pt-1 text-sm text-muted">Tap a page to leave it out</p>
      <div role="group" aria-label={`Pages of ${item.file.name}`} className="flex gap-1.5 overflow-x-auto p-2">
        {Array.from({ length: item.pageCount! }, (_, p) => {
          const skipped = item.skip.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={!skipped}
              aria-label={`Page ${p + 1}, ${skipped ? 'left out' : 'included'}`}
              onClick={() => onToggle(p)}
              className="relative grid shrink-0 justify-items-center gap-1 rounded-xl p-1.5 text-sm hover:bg-tile-hover"
            >
              <PageThumb thumbs={thumbs} doc={item.id} index={p} className={cx('h-24 w-20', skipped && 'opacity-25 grayscale')} />
              {skipped && <span className="absolute inset-x-0 top-7 grid place-items-center text-danger"><Glyph name="close" className="size-11" /></span>}
              <span className={cx(skipped && 'line-through')}>{p + 1}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
