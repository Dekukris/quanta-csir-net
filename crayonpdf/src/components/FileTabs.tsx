import { formatBytes, plural } from '../lib/format';
import type { PdfItem } from '../lib/usePdfFiles';
import { FileButton } from './files';
import { cx, Glyph, IconButton, ProblemBox } from './ui';

/** The files in a batch. With more than one, tapping a row chooses which one to preview. */
export function FileTabs({ items, current, onSelect, onRemove, onAdd }: {
  items: PdfItem[];
  current?: string;
  onSelect?: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: (files: File[]) => void;
}) {
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Files">
        {items.map((item) => {
          const details = (
            <>
              <span className="block truncate font-medium" title={item.file.name}>{item.file.name}</span>
              <span className="block text-sm text-muted">
                {item.pageCount !== null ? plural(item.pageCount, 'page') : item.error ? 'Couldn’t open' : 'Opening…'} · {formatBytes(item.file.size)}
              </span>
            </>
          );
          const pickable = onSelect && items.length > 1;
          return (
            <li key={item.id} data-testid="file-row" className={cx('rounded-[18px] border bg-solid p-1.5', pickable && item.id === current ? 'border-primary' : 'border-line')}>
              <div className="flex items-center gap-1">
                {pickable ? (
                  <button type="button" aria-pressed={item.id === current} onClick={() => onSelect(item.id)} className="min-h-12 min-w-0 flex-1 rounded-xl px-2.5 text-left hover:bg-tile-hover">
                    {details}
                  </button>
                ) : (
                  <div className="min-w-0 flex-1 px-2.5 py-1">{details}</div>
                )}
                <IconButton label={`Remove ${item.file.name}`} onClick={() => onRemove(item.id)}><Glyph name="close" /></IconButton>
              </div>
              {item.error && <div className="p-1.5"><ProblemBox message={item.error.message} hint={item.error.hint} /></div>}
            </li>
          );
        })}
      </ul>
      <FileButton kinds={['pdf']} multiple onFiles={onAdd}><Glyph name="plus" /> Add more PDFs</FileButton>
    </>
  );
}

/** Why a batch can't start yet, if it can't. */
export function batchProblem(items: PdfItem[]): string | undefined {
  if (items.some((i) => i.error)) return 'Remove the file marked in red to continue.';
  if (items.some((i) => i.pageCount === null)) return items.length > 1 ? 'Opening your files…' : 'Opening your file…';
  return undefined;
}
