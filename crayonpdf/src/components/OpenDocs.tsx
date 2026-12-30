import { closeDoc, desk } from '../lib/desk';
import { formatBytes } from '../lib/format';
import { useStore } from '../lib/store';
import { Glyph, IconButton } from './ui';

/** The PDFs that are open, newest first. */
export function OpenDocs({ most = 8 }: { most?: number }) {
  const docs = useStore(desk).slice(0, most);
  if (docs.length === 0) return null;
  return (
    <section aria-labelledby="open-docs">
      <h2 id="open-docs" className="mb-3 text-xl font-bold">Open PDFs</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {docs.map((d) => (
          <li key={d.id} className="glass flex min-w-0 items-center rounded-[20px] pr-1.5">
            <a href={`#/view/${d.id}`} className="flex min-h-15 min-w-0 flex-1 items-center gap-3 rounded-[20px] px-4 hover:bg-tile-hover">
              <Glyph name="file" className="size-6 shrink-0 text-primary" />
              <span className="min-w-0"><span className="block truncate font-semibold">{d.name}</span><span className="block text-sm text-muted">{formatBytes(d.size)}</span></span>
            </a>
            <IconButton label={`Close ${d.name}`} onClick={() => closeDoc(d.id)}><Glyph name="close" /></IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
