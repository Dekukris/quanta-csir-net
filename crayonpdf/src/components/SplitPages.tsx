import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { plural } from '../lib/format';
import type { Thumbnailer } from '../lib/thumbs';
import { Modal } from './Modal';
import { PageThumb } from './PageThumb';
import { Button, cx, Glyph, IconButton } from './ui';

/** White reads on all of these, in both themes. */
const COLORS = ['#1d4ed8', '#b85000', '#7c3aed', '#0f766e', '#be185d', '#4d7c0f'];
export const partColor = (part: number) => COLORS[part % COLORS.length]!;

/**
 * The file's pages in a small window of their own, so that the settings stay within reach however long the file is.
 * With `onPick`, tapping a page chooses it. For the keyboard it's one stop, and the arrow keys go from page to page.
 */
export function SplitPages({ thumbs, doc, count, files, word, status, onPick }: {
  thumbs: Thumbnailer;
  doc: string;
  count: number;
  /** The files each page goes to, counted from 1. */
  files: Map<number, number[]>;
  word: 'File' | 'Part';
  status: string;
  onPick?: (page: number) => void;
}) {
  const [at, setAt] = useState(0);
  const [close, setClose] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const here = Math.min(at, count - 1);
  const label = (page: number) => {
    const used = files.get(page);
    return used ? `${word} ${used.join(', ')}` : 'Not used';
  };

  const move = (event: KeyboardEvent) => {
    const tiles = [...list.current!.querySelectorAll('button')];
    const across = tiles.filter((t) => t.offsetTop === tiles[0]!.offsetTop).length;
    const to = { ArrowRight: here + 1, ArrowLeft: here - 1, ArrowDown: here + across, ArrowUp: here - across, Home: 0, End: count - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (to >= 0 && to < count) tiles[to]!.focus();
  };

  return (
    <section aria-label="Pages of this file" className="rounded-2xl border border-line">
      <div className="flex items-center justify-between gap-2 border-b border-line py-1.5 pr-1.5 pl-4">
        <p role="status" className="text-sm font-medium">{status}</p>
        <Button className="min-h-11 shrink-0 px-3 text-sm" onClick={() => setClose(true)}><Glyph name="look" /> Look closer</Button>
      </div>
      <ul ref={list} onKeyDown={onPick && move} aria-label="Page previews"
        className="relative grid max-h-[min(26rem,55dvh)] grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2.5 overflow-y-auto overscroll-contain p-2.5 lg:max-h-[min(44rem,70dvh)]">
        {Array.from({ length: count }, (_, page) => {
          const used = files.get(page);
          const inside = (
            <>
              <PageThumb thumbs={thumbs} doc={doc} index={page} className={cx('h-32 w-full', !used && 'opacity-50')} />
              <span>Page {page + 1}</span>
              <span className={cx('rounded-full px-2.5 py-0.5 text-xs', used ? 'font-semibold text-white' : 'text-muted')} style={used && { background: partColor(used[0]! - 1) }}>{label(page)}</span>
            </>
          );
          const look = cx('grid w-full justify-items-center gap-1 rounded-2xl border-2 p-2 text-center text-sm', used ? 'bg-solid' : 'border-line');
          const edge = used && { borderColor: partColor(used[0]! - 1) };
          return (
            <li key={page}>
              {onPick ? (
                <button type="button" aria-pressed={!!used} tabIndex={page === here ? 0 : -1} className={cx(look, 'hover:bg-tile-hover')} style={edge}
                  onFocus={() => setAt(page)} onClick={() => { setAt(page); onPick(page); }}>{inside}</button>
              ) : <div className={look} style={edge}>{inside}</div>}
            </li>
          );
        })}
      </ul>
      {close && (
        <Modal title={`Page ${here + 1} of ${count}`} onClose={() => setClose(false)}>
          <BigPage key={here} thumbs={thumbs} doc={doc} page={here} />
          <div className="mt-4 flex items-center justify-between gap-2">
            <IconButton label="Page before" aria-disabled={here === 0} onClick={() => here > 0 && setAt(here - 1)}><Glyph name="back" /></IconButton>
            {onPick
              ? <Button aria-pressed={files.has(here)} onClick={() => onPick(here)}>{files.has(here) ? <><Glyph name="tick" /> {label(here)}</> : 'Choose this page'}</Button>
              : <span>{label(here)}</span>}
            <IconButton label="Page after" aria-disabled={here === count - 1} onClick={() => here < count - 1 && setAt(here + 1)}><Glyph name="forward" /></IconButton>
          </div>
        </Modal>
      )}
    </section>
  );
}

function BigPage({ thumbs, doc, page }: { thumbs: Thumbnailer; doc: string; page: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    thumbs.page(doc, page, 1400).then((u) => live && setUrl(u), () => {});
    return () => {
      live = false;
    };
  }, [thumbs, doc, page]);
  return (
    <div className="grid h-[min(60dvh,40rem)] place-items-center">
      {url ? <img src={url} alt={`Page ${page + 1}`} className="max-h-[min(60dvh,40rem)] max-w-full rounded-md border border-line bg-white" /> : <p className="text-muted">Drawing page {page + 1}…</p>}
    </div>
  );
}

export const leftOver = (count: number, files: Map<number, number[]>) => {
  const unused = count - files.size;
  return unused ? `${plural(unused, 'page')} won’t be in any part.` : null;
};
