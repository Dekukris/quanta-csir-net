import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Size } from '../../lib/edit';
import { toAppError, type AppError } from '../../lib/errors';
import { saveBlob, sortFiles } from '../../lib/files';
import { formatBytes } from '../../lib/format';
import type { PageText } from '../../lib/processors/pageText';
import { closeDoc, desk, rememberPage } from '../../lib/desk';
import { canShare, read, share as shareFiles } from '../../lib/handover';
import { useStore } from '../../lib/store';
import type { Thumbnailer } from '../../lib/thumbs';
import { FileButton } from '../files';
import { Modal } from '../Modal';
import { ToolsSheet } from '../NextTools';
import { Button, cx, Glyph, IconButton, ProblemBox } from '../ui';
import { closerZoom, furtherZoom, layOut, limitZoom, pageAt, type Layout } from './layout';
import { PageView } from './PageView';
import { PrintDialog } from './PrintDialog';
import { useSearch } from './useSearch';

interface ReaderProps {
  file: File;
  /** Among the open files. */
  id: string;
  /** In the thumbnailer. */
  doc: string;
  /** Page to begin at, zero-based. */
  start: number;
  thumbs: Thumbnailer;
  onClose: () => void;
}

/** A PDF filling the whole screen. As a native dialog it keeps the rest of the app out of reach, and Escape or Android's back button closes it. */
export function Reader({ file, id, doc, start, thumbs, onClose }: ReaderProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [sizes, setSizes] = useState<Size[] | null>(null);
  const [problem, setProblem] = useState<AppError | null>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const title = document.title;
    document.title = file.name; // Also the name suggested when "printing" to a file.
    document.documentElement.classList.add('reading');
    return () => {
      document.title = title;
      document.documentElement.classList.remove('reading');
    };
  }, [file]);
  useEffect(() => {
    let live = true;
    thumbs.sizes(doc).then((all) => live && setSizes(all), (error) => live && setProblem(toAppError(error, file.name)));
    return () => {
      live = false;
    };
  }, [thumbs, doc, file]);

  const [finding, setFinding] = useState(false);
  return (
    <dialog ref={dialog} aria-label={file.name}
      // A dialog inside this one closing is reported here too.
      onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onCancel={(e) => { if (finding && e.target === e.currentTarget) { e.preventDefault(); setFinding(false); } }}
      className="m-0 size-full max-h-none max-w-none bg-(--base) text-ink outline-none">
      {sizes ? <Pages file={file} id={id} doc={doc} start={start} thumbs={thumbs} sizes={sizes} finding={finding} setFinding={setFinding} close={() => dialog.current?.close()} /> : (
        <div className="grid h-full place-items-center p-4">
          <div className="grid justify-items-center gap-4">
            {problem ? <ProblemBox message={problem.message} hint={problem.hint} /> : <p role="status" className="text-muted">Opening {file.name}…</p>}
            <Button onClick={() => dialog.current?.close()}>Close</Button>
          </div>
        </div>
      )}
    </dialog>
  );
}

function Pages({ file, id, doc, start, thumbs, sizes, finding, setFinding, close }: Omit<ReaderProps, 'onClose'> & { sizes: Size[]; finding: boolean; setFinding: (on: boolean) => void; close: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [range, setRange] = useState({ first: 0, last: 0, current: 0 });
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState<'print' | 'tools' | 'files' | null>(null);
  const docs = useStore(desk);
  const layout = useMemo(() => layOut(sizes, screen.width || 360, zoom), [sizes, screen.width, zoom]);

  const [texts] = useState(() => new Map<number, Promise<PageText>>());
  const text = useCallback((index: number) => {
    let found = texts.get(index);
    if (!found) texts.set(index, (found = thumbs.text(doc, index)));
    return found;
  }, [texts, thumbs, doc]);

  useLayoutEffect(() => {
    const target = scroller.current!;
    const measure = () => setScreen({ width: target.clientWidth, height: target.clientHeight });
    measure();
    target.focus({ preventScroll: true }); // So the arrow keys scroll straight away.
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  // ---- Where we are ----
  const place = useRef({ top: 0, left: 0 });
  const track = useCallback((at: Layout) => {
    const { scrollTop, scrollLeft, clientHeight } = scroller.current!;
    place.current = { top: scrollTop, left: scrollLeft };
    // One screen extra on both sides, so pages are ready before they arrive.
    const next = { first: pageAt(at, scrollTop - clientHeight), last: pageAt(at, scrollTop + 2 * clientHeight), current: scrollTop + clientHeight >= at.total.height - 2 ? at.tops.length - 1 : pageAt(at, scrollTop + clientHeight / 3) };
    setRange((old) => (old.first === next.first && old.last === next.last && old.current === next.current ? old : next));
  }, []);
  const goTo = useCallback((page: number) => {
    scroller.current!.scrollTop = layoutNow.current.tops[page]! - 8;
  }, []);

  // ---- Zoom. The spot under the fingers, or the middle of the screen, stays where it is. ----
  const layoutNow = useRef(layout);
  const fixed = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const target = scroller.current!;
    const old = layoutNow.current;
    layoutNow.current = layout;
    if (old !== layout && place.current.top + place.current.left > 0) {
      const at = fixed.current ?? { x: target.clientWidth / 2, y: target.clientHeight / 2 };
      const page = pageAt(old, place.current.top + at.y);
      const down = (place.current.top + at.y - old.tops[page]!) / old.heights[page]!;
      const across = (place.current.left + at.x - old.left) / old.width;
      target.scrollTop = layout.tops[page]! + down * layout.heights[page]! - at.y;
      target.scrollLeft = layout.left + across * layout.width - at.x;
    } else if (old !== layout) target.scrollLeft = (layout.total.width - target.clientWidth) / 2;
    fixed.current = null;
    track(layout);
  }, [layout, track, screen.height]);

  // Pick up where it was left. After the effect above, so that the layout is the measured one.
  const begun = useRef(false);
  useLayoutEffect(() => {
    if (begun.current || screen.width === 0) return;
    begun.current = true;
    if (start > 0 && start < sizes.length) goTo(start);
  }, [screen.width, start, sizes.length, goTo, layout]);
  useEffect(() => {
    if (!begun.current) return;
    const timer = setTimeout(() => rememberPage(id, range.current), 400);
    return () => clearTimeout(timer);
  }, [id, range]);

  const zoomNow = useRef(zoom);
  useEffect(() => {
    zoomNow.current = zoom;
  }, [zoom]);
  useEffect(() => {
    const target = scroller.current!;
    const spot = (x: number, y: number) => {
      const box = target.getBoundingClientRect();
      return { x: x - box.left, y: y - box.top };
    };
    let pinch: { apart: number; zoom: number } | null = null;
    const apart = ([a, b]: Touch[]) => Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
    const touch = (e: TouchEvent) => {
      if (e.touches.length !== 2) return void (pinch = null);
      e.preventDefault();
      const fingers = [...e.touches];
      if (!pinch) return void (pinch = { apart: apart(fingers), zoom: zoomNow.current });
      fixed.current = spot((fingers[0]!.clientX + fingers[1]!.clientX) / 2, (fingers[0]!.clientY + fingers[1]!.clientY) / 2);
      setZoom(limitZoom(pinch.zoom * (apart(fingers) / pinch.apart)));
    };
    // Ctrl and the wheel, which is also how a laptop's touchpad reports a pinch.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      fixed.current = spot(e.clientX, e.clientY);
      setZoom((z) => limitZoom(z * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.003))));
    };
    const quiet = { passive: false };
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) target.addEventListener(type, touch, quiet);
    target.addEventListener('wheel', wheel, quiet);
    return () => {
      for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) target.removeEventListener(type, touch);
      target.removeEventListener('wheel', wheel);
    };
  }, []);

  // ---- Search ----
  const startPage = useCallback(() => pageAt(layoutNow.current, place.current.top), []);
  const search = useSearch(finding ? query : '', sizes.length, text, startPage);
  const hit = search.hits[search.current];
  useEffect(() => {
    if (!hit) return;
    let live = true;
    void text(hit.page).then(({ pieces }) => {
      const piece = pieces[hit.parts[0]?.piece ?? -1];
      if (!live || !piece) return;
      const target = scroller.current!;
      const at = layoutNow.current;
      const y = at.tops[hit.page]! + piece.y * at.heights[hit.page]!;
      const x = at.left + piece.x * at.width;
      if (y < target.scrollTop + 20 || y > target.scrollTop + target.clientHeight * 0.75) target.scrollTop = y - target.clientHeight / 3;
      if (x < target.scrollLeft || x > target.scrollLeft + target.clientWidth * 0.8) target.scrollLeft = x - target.clientWidth / 4;
    });
    return () => {
      live = false;
    };
  }, [hit, text]);
  const stopFinding = () => {
    setFinding(false);
    scroller.current?.focus({ preventScroll: true });
  };
  const found = !search.wanted ? '' : search.hits.length ? `${search.current + 1} of ${search.hits.length}` : search.searching ? 'Searching…' : search.hasText ? 'Not found' : 'No text to search';

  // ---- Actions ----
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  const share = async () => {
    const shared = file.type ? file : new File([file], file.name, { type: 'application/pdf' });
    if (!canShare([shared])) return setNotice('This browser can’t share files. Save the PDF, then attach it where you need it.');
    if (!(await shareFiles([shared]))) setNotice('Sharing didn’t work. Save the PDF, then attach it where you need it.');
  };
  const actions: { label: string; icon: 'pencil' | 'tools' | 'save' | 'share' | 'print'; run: () => void }[] = [
    { label: 'Edit', icon: 'pencil', run: () => { window.location.hash = `#/edit/${id}`; } },
    { label: 'Tools', icon: 'tools', run: () => setOpen('tools') },
    { label: 'Save', icon: 'save', run: () => { saveBlob(file, file.name); setNotice('Saved to your downloads.'); } },
    { label: 'Share', icon: 'share', run: () => void share() },
    { label: 'Print', icon: 'print', run: () => setOpen('print') },
  ];
  const buttons = (className: string) => actions.map((a) => (
    <button key={a.label} type="button" onClick={a.run} className={cx('items-center justify-center rounded-xl font-medium hover:bg-tile-hover', className)}>
      <Glyph name={a.icon} /> {a.label}
    </button>
  ));
  const keys = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || open) return;
    const key = e.key.toLowerCase();
    if (key === 'f') setFinding(true);
    else if (key === 'p') setOpen('print');
    else return;
    e.preventDefault();
  };

  return (
    <div className="flex h-full flex-col" onKeyDown={keys}>
      <header className="z-10 flex min-h-15 shrink-0 items-center gap-1 border-b border-line bg-solid px-2 pt-[env(safe-area-inset-top)]">
        {finding ? (
          <SearchBar query={query} setQuery={setQuery} found={found} canStep={search.hits.length > 1} step={search.step} onClose={stopFinding} />
        ) : (
          <>
            <IconButton label="Close" onClick={close}><Glyph name="back" /></IconButton>
            <h1 className="min-w-0 flex-1 truncate px-1 text-lg font-bold" title={file.name}>{file.name}</h1>
            <IconButton label="Search" className="text-ink" onClick={() => setFinding(true)}><Glyph name="search" /></IconButton>
            <button type="button" aria-label={`Open files: ${docs.length}`} title="Open files" onClick={() => setOpen('files')} className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-tile-hover">
              <span className="grid size-6 place-items-center rounded-lg border-2 border-current text-sm font-bold">{docs.length}</span>
            </button>
            <div className="hidden gap-1 sm:flex">{buttons('inline-flex min-h-11 gap-2 px-3')}</div>
          </>
        )}
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroller} tabIndex={0} role="region" aria-label="Pages" data-testid="view-scroller" onScroll={() => track(layoutNow.current)} className="absolute inset-0 overflow-auto overscroll-contain outline-none [touch-action:pan-x_pan-y]">
          <div className="relative" style={layout.total}>
            {Array.from({ length: range.last - range.first + 1 }, (_, i) => range.first + i).map((index) => screen.width > 0 && index < sizes.length && (
              <PageView key={index} doc={doc} index={index} thumbs={thumbs} text={text} hits={search.byPage.get(index)} onPage={goTo}
                box={{ left: layout.left, top: layout.tops[index]!, width: layout.width, height: layout.heights[index]! }} />
            ))}
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-3 grid justify-items-center gap-2 px-3">
          <p role="status" className={cx('max-w-md rounded-xl', notice && 'border border-line bg-solid px-4 py-2.5 shadow-lg')}>{notice}</p>
          <div role="group" aria-label="Page and zoom" className="pointer-events-auto flex items-center rounded-2xl border border-line bg-solid px-1 shadow-[0_6px_20px_var(--shade)]">
            <PageBox page={range.current + 1} count={sizes.length} onGo={(n) => goTo(n - 1)} />
            <span aria-hidden="true" className="mx-1 h-6 w-px bg-line" />
            <IconButton label="Zoom out" onClick={() => setZoom(furtherZoom)}><Glyph name="minus" /></IconButton>
            <button type="button" title="Fit to width" aria-label={`Zoom ${Math.round(zoom * 100)}%. Fit to width`} className="min-h-11 min-w-14 rounded-xl hover:bg-tile-hover" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <IconButton label="Zoom in" onClick={() => setZoom(closerZoom)}><Glyph name="plus" /></IconButton>
          </div>
        </div>
      </div>

      <nav aria-label="Actions" className="grid shrink-0 grid-cols-5 border-t border-line bg-solid px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] sm:hidden">{buttons('flex min-h-13 flex-col gap-0.5 text-sm')}</nav>
      {open === 'tools' && <ToolsSheet onClose={() => setOpen(null)} onPick={(tool) => { window.location.hash = `#/${tool}/${id}`; }} />}
      {open === 'files' && <FilesSheet current={id} onClose={() => setOpen(null)} />}
      {open === 'print' && <PrintDialog doc={doc} name={file.name} sizes={sizes} page={range.current} thumbs={thumbs} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** The other open PDFs, and a way to open more. */
function FilesSheet({ current, onClose }: { current: string; onClose: () => void }) {
  const docs = useStore(desk);
  const go = (id: string) => {
    onClose();
    if (id !== current) window.location.replace(`#/view/${id}`); // Back leaves the reader, rather than going through every file
  };
  const close = (id: string) => {
    closeDoc(id);
    if (id !== current) return;
    const next = desk.get()[0];
    window.location.replace(next ? `#/view/${next.id}` : '#/');
  };
  return (
    <Modal title="Open files" onClose={onClose}>
      <ul className="mb-3 grid grid-cols-[minmax(0,1fr)] gap-2">
        {docs.map((d) => (
          <li key={d.id} className={cx('flex items-center rounded-2xl border bg-tile pr-1', d.id === current ? 'border-primary' : 'border-line')}>
            <button type="button" aria-current={d.id === current || undefined} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 text-left hover:bg-tile-hover" onClick={() => go(d.id)}>
              <Glyph name="file" className="size-6 shrink-0 text-primary" />
              <span className="min-w-0"><span className="block truncate font-semibold">{d.name}</span><span className="block text-sm text-muted">{formatBytes(d.size)}</span></span>
            </button>
            <IconButton label={`Close ${d.name}`} onClick={() => close(d.id)}><Glyph name="close" /></IconButton>
          </li>
        ))}
      </ul>
      <FileButton kinds={['pdf']} multiple variant="primary" className="w-full" onFiles={(files) => { const pdfs = sortFiles(files, 'pdf').good; if (pdfs.length) { onClose(); read(pdfs); } }}><Glyph name="plus" /> Open more PDFs</FileButton>
    </Modal>
  );
}

function SearchBar({ query, setQuery, found, canStep, step, onClose }: { query: string; setQuery: (q: string) => void; found: string; canStep: boolean; step: (by: 1 | -1) => void; onClose: () => void }): ReactNode {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  return (
    <search className="flex min-w-0 flex-1 items-center gap-1">
      <IconButton label="Close search" onClick={onClose}><Glyph name="back" /></IconButton>
      <input ref={input} type="search" autoFocus aria-label="Search this PDF" placeholder="Search this PDF" enterKeyHint="search" autoComplete="off" spellCheck={false} value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return;
          e.preventDefault();
          if (e.key === 'Escape') onClose();
          else step(e.shiftKey ? -1 : 1);
        }}
        className="min-h-11 min-w-0 flex-1 rounded-xl bg-transparent px-2 text-lg outline-none placeholder:text-muted focus-visible:outline-none" />
      <span role="status" className="shrink-0 px-1 text-sm text-muted">{found}</span>
      <IconButton label="Previous result" aria-disabled={!canStep} onClick={() => step(-1)}><Glyph name="up" /></IconButton>
      <IconButton label="Next result" aria-disabled={!canStep} onClick={() => step(1)}><Glyph name="down" /></IconButton>
    </search>
  );
}

/** Shows the page you're on. Type another number to go there. */
function PageBox({ page, count, onGo }: { page: number; count: number; onGo: (page: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const go = () => {
    const wanted = Number.parseInt(typed ?? '', 10);
    if (wanted) onGo(Math.min(count, Math.max(1, wanted)));
    setTyped(null);
  };
  return (
    <form className="flex items-center pr-1" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <input aria-label={`Page, of ${count}`} inputMode="numeric" autoComplete="off" value={typed ?? page} style={{ width: `${Math.max(2, String(count).length) + 2}ch` }}
        onFocus={(e) => e.target.select()} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} onBlur={() => typed !== null && go()}
        className="min-h-11 rounded-xl bg-transparent text-center font-semibold hover:bg-tile-hover" />
      <span className="text-muted">/ {count}</span>
    </form>
  );
}
