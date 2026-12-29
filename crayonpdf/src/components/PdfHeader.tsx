import { formatBytes, plural } from '../lib/format';
import type { PdfItem } from '../lib/usePdfFiles';
import { FileButton } from './files';
import { ProblemBox } from './ui';

export function PdfHeader({ item, onReplace }: { item: PdfItem; onReplace: (files: File[]) => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold" title={item.file.name}>{item.file.name}</p>
          <p className="text-sm text-muted" role="status">
            {item.pageCount !== null ? plural(item.pageCount, 'page') : item.error ? 'Couldn’t open' : 'Opening…'} · {formatBytes(item.file.size)}
          </p>
        </div>
        <FileButton kinds={['pdf']} onFiles={onReplace}>Change file</FileButton>
      </div>
      {item.error && <ProblemBox message={item.error.message} hint={item.error.hint} />}
    </>
  );
}
