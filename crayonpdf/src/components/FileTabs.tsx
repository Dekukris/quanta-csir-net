import { formatBytes, plural } from '../lib/format';
import type { AppError } from '../lib/errors';
import type { FileKind } from '../lib/files';
import { FileButton } from './files';
import { isLocked, UnlockHere } from './UnlockHere';
import { cx, Glyph, IconButton, ProblemBox } from './ui';

export interface FileItem {
  id: string;
  file: File;
  /** null while it's being opened. Left out for files we don't look inside. */
  pageCount?: number | null;
  error?: AppError | null;
}

/** The files in a batch. With more than one, tapping a row chooses which one to preview. */
export function FileTabs({ items, current, onSelect, onRemove, onAdd, onUnlock, kind = 'pdf', addLabel = 'Add more PDFs' }: {
  items: FileItem[];
  current?: string;
  onSelect?: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: (files: File[]) => void;
  onUnlock?: (item: FileItem, password: string) => Promise<void>;
  kind?: FileKind;
  addLabel?: string;
}) {
  return (
    <>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label="Files">
        {items.map((item) => {
          const details = (
            <>
              <span className="block truncate font-medium" title={item.file.name}>{item.file.name}</span>
              <span className="block text-sm text-muted">
                {item.error ? (onUnlock && isLocked(item) ? 'Locked · ' : 'Couldn’t open · ') : item.pageCount === null ? 'Opening… · ' : item.pageCount !== undefined && `${plural(item.pageCount, 'page')} · `}
                {formatBytes(item.file.size)}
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
              {item.error && (onUnlock && isLocked(item) ? <UnlockHere item={item} onUnlock={onUnlock} /> : <div className="p-1.5"><ProblemBox message={item.error.message} hint={item.error.hint} /></div>)}
            </li>
          );
        })}
      </ul>
      <FileButton kinds={[kind]} multiple onFiles={onAdd}><Glyph name="plus" /> {addLabel}</FileButton>
    </>
  );
}

/** Why a batch can't start yet, if it can't. */
export function batchProblem(items: FileItem[]): string | undefined {
  if (items.some((i) => i.error)) return items.every((i) => !i.error || isLocked(i)) ? 'Type the password above, or remove the locked file.' : 'Remove the file marked in red to continue.';
  if (items.some((i) => i.pageCount === null)) return items.length > 1 ? 'Opening your files…' : 'Opening your file…';
  return undefined;
}
