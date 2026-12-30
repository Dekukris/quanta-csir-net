import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { clearDraft, draftKey, DraftSaver } from '../../lib/draft';
import { canRetype, following, freeSpot, goneOf, isChanged, itemOf, moveBox, ownLetters, putText, zoomItem, turnItem, type Lifted, newPages, pageNumber, renumber, rotate, rubOut, shownSize, stampPages, turned, type EditPage, type Item, type Size, type TextItem } from '../../lib/edit';
import { toAppError, type AppError } from '../../lib/errors';
import { plural } from '../../lib/format';
import { useOnScreen } from '../../lib/handover';
import { fitText, textWidth } from '../../lib/measure';
import { readPicture } from '../../lib/signature';
import type { PageRuns, Show, TextRun } from '../../lib/processors/textRuns';
import type { Thumbnailer } from '../../lib/thumbs';
import type { Point, Quality } from '../../lib/types';
import { useHistory } from '../../lib/useHistory';
import { useEstimate, useJob } from '../../lib/useJob';
import { linesOf, type Line } from '../../lib/words';
import { FileButton } from '../files';
import { JobPanel } from '../JobPanel';
import { Modal } from '../Modal';
import { QualityPicker } from '../QualityPicker';
import { Button, cx, Glyph, IconButton, ProblemBox, TextField } from '../ui';
import { PageRail } from './PageRail';
import { PageFonts } from './pageFonts';
import { SIGNATURE_WIDTH, SignatureDialog, type Signature } from './SignatureDialog';
import { createItem, describe, Stage } from './Stage';
import { isWordMode, REPEATS, START, type MakeMode, type Mode, type Style } from './style';
import { StyleBar } from './StyleBar';

type GlyphName = Parameters<typeof Glyph>[0]['name'];
const WORDS = 'Drag over the words, or tap one.';
const MODES: { mode: Mode; label: string; hint: string }[] = [
  { mode: 'select', label: 'Select', hint: 'Tap something you’ve added to move, size or turn it. To change the PDF’s own words, choose Edit text.' },
  { mode: 'retype', label: 'Edit text', hint: 'Tap a line of the PDF’s own text to change it.' },
  { mode: 'text', label: 'Add text', hint: 'Tap the page where the text should start.' },
  { mode: 'highlight', label: 'Highlight', hint: WORDS },
  { mode: 'underline', label: 'Underline', hint: WORDS },
  { mode: 'strike', label: 'Strike', hint: WORDS },
  { mode: 'ink', label: 'Draw', hint: 'Draw with one finger. Two fingers move and zoom the page.' },
  { mode: 'erase', label: 'Eraser', hint: 'Rub over drawings, marks and shapes you’ve added.' },
  { mode: 'tick', label: 'Tick', hint: 'Tap where the tick should go.' },
  { mode: 'cross', label: 'Cross', hint: 'Tap where the cross should go.' },
  { mode: 'dot', label: 'Dot', hint: 'Tap the circle to fill in.' },
  { mode: 'date', label: 'Date', hint: 'Tap where today’s date should go. You can change it.' },
  { mode: 'cover', label: 'White-out', hint: 'Drag over what you want to cover, then type on top with Add text.' },
  { mode: 'box', label: 'Box', hint: 'Drag on the page to draw a box.' },
  { mode: 'oval', label: 'Oval', hint: 'Drag on the page to draw an oval.' },
  { mode: 'line', label: 'Line', hint: 'Drag on the page to draw a line.' },
  { mode: 'arrow', label: 'Arrow', hint: 'Drag towards what the arrow should point at.' },
];
const MAX_ZOOM = 5;
/** How tall a line should be on screen while it's being changed, in pixels. */
const READABLE = 24;
const limit = (zoom: number) => Math.min(MAX_ZOOM, Math.max(1, Math.round(zoom * 100) / 100));

interface EditorProps {
  file: File;
  doc: string;
  pageCount: number;
  thumbs: Thumbnailer;
  /** Pages from an earlier session, to carry on with. */
  draft: EditPage[] | null;
  /** Leave the editor. The work stays. */
  onClose: () => void;
  onOpenAnother: () => void;
}

/** The whole screen, for a page and the tools to work on it. A native dialog keeps the rest of the app out of reach. */
export function Editor({ file, doc, pageCount, thumbs, draft, onClose, onOpenAnother }: EditorProps) {
  const history = useHistory<EditPage[]>(draft ?? newPages(pageCount));
  const { now: pages, seal, undo, redo } = history;
  const commit: typeof history.commit = (change, tag) => history.commit((all) => {
    const next = change(all);
    return next === all ? all : renumber(next);
  }, tag);
  const [currentId, setCurrentId] = useState(pages[0]!.id);
  const [mode, setMode] = useState<Mode>('select');
  const [style, setStyle] = useState<Style>(START);
  const [selected, setSelected] = useState<string | null>(null);
  const [writing, setWriting] = useState<TextItem | null>(null);
  /** The PDF's own text that's being typed over. */
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const [sheet, setSheet] = useState<'sign' | 'save' | 'more' | null>(null);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [organising, setOrganising] = useState(() => window.matchMedia('(min-width: 40rem) and (min-height: 58rem)').matches);
  const [quality, setQuality] = useState<Quality>('original');
  const [said, setSaid] = useState(draft ? 'Your earlier changes are here.' : '');
  const [problem, setProblem] = useState<AppError | null>(null);

  // Undoing can take away the page being shown.
  const lastIndex = useRef(0);
  const found = pages.findIndex((p) => p.id === currentId);
  const index = found >= 0 ? found : Math.min(lastIndex.current, pages.length - 1);
  const page = pages[index]!;
  useEffect(() => {
    lastIndex.current = index;
  });
  const without = useMemo(() => [...(page.gone ?? []), ...(lifted ? [lifted.gone] : [])].flatMap((g) => g.shows), [page.gone, lifted]);
  const picture = usePagePicture(thumbs, doc, page.src, without);
  const read = useRuns(thumbs, doc, page.src, mode === 'retype');
  const runs = useMemo(() => {
    const gone = new Set(without.map(([show]) => show));
    return (read?.runs ?? []).filter((r) => canRetype(r) && !gone.has(r.shows[0]![0]));
  }, [read, without]);
  // Messages make way for the hints again.
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(''), 6000);
    return () => clearTimeout(timer);
  }, [said]);
  const words = useWords(thumbs, doc, page.src, picture.size, isWordMode(mode));
  const item = page.items.find((i) => i.id === selected) ?? null;
  const changed = isChanged(pages, pageCount);

  const setPage = (change: (page: EditPage) => EditPage, tag?: string) => commit((all) => {
    const target = all.find((p) => p.id === page.id);
    const next = target && change(target);
    return !next || next === target ? all : all.map((p) => (p === target ? next : p));
  }, tag);
  // The draft includes text that's still being typed.
  const drafted = useMemo(() => (writing && (writing.text.trim() || lifted) ? pages.map((p) => (p.id === page.id ? putText(p, writing, lifted) : p)) : pages), [pages, page.id, writing, lifted]);
  useDraft(file, drafted, isChanged(drafted, pageCount));
  const setItem = (next: Item, tag?: string) => setPage((p) => ({ ...p, items: p.items.map((i) => (i.id === next.id ? next : i)) }), tag);
  const add = (...next: Item[]) => {
    setPage((p) => ({ ...p, items: [...p.items, ...next] }));
    pick(next.at(-1)!.id);
  };
  const pick = (id: string | null) => {
    setSelected(id);
    if (!id) return;
    setSaid('');
    if (mode === 'retype') setMode('select');
  };
  const remove = (id: string) => {
    setPage((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
    setSelected(null);
    setSaid('Removed');
  };
  const erase = (at: Point, reach: number, gesture: string) => setPage((p) => {
    const items = rubOut(p.items, at, reach);
    return items === p.items ? p : { ...p, items };
  }, gesture);

  const create = (next: Item[]) => {
    const [first] = next;
    if (!first) return;
    if (first.kind === 'text') {
      setSelected(null);
      setWriting(first);
      return setMode('select');
    }
    add(...next);
    if (REPEATS.has(mode)) setSelected(null);
    else setMode('select');
  };
  /** Text joins the page when typing stops. An emptied box is taken away. */
  const write = (next: TextItem | null) => {
    if (next) return setWriting(next);
    if (!writing) return;
    setWriting(null);
    setLifted(null);
    const known = page.items.find((i) => i.id === writing.id);
    if (known !== writing) setPage((p) => putText(p, writing, lifted));
    if (!writing.text.trim()) return known || lifted ? (setSelected(null), setSaid('Removed')) : undefined;
    // Changing the PDF's own text usually goes on to the next line. Anything new can be moved first.
    if (!lifted) setSelected(writing.id);
    if (writing.font && !!writing.bold === writing.font.bold && !ownLetters(writing)) setSaid('The PDF’s own font doesn’t have every letter you typed, so this line uses a similar one.');
  };
  const retype = (run: TextRun, spot: DOMRect) => {
    if (!read || !picture.size) return;
    const size = picture.size;
    const make = (r: TextRun) => ({ item: fitText(itemOf(r, read.fonts[r.font]!, page.src, size)), gone: goneOf(r, read.shows) });
    const { item: was, gone } = make(run);
    setSelected(null);
    setSaid('');
    zoomTo(limit(Math.max(zoom, zoom * Math.min(4, READABLE / spot.height))), spot.left, spot.top);
    setLifted({ was, gone, after: following(run, runs).map(make) });
    setWriting(was);
  };
  /** The middle of the part of the page that's on screen, and how much of its width that is. */
  const inView = () => {
    const [view, sheet] = [scroller.current!.getBoundingClientRect(), scroller.current!.querySelector('[data-testid=stage]')!.getBoundingClientRect()];
    const [left, right] = [Math.max(view.left, sheet.left), Math.min(view.right, sheet.right)];
    const [top, bottom] = [Math.max(view.top, sheet.top), Math.min(view.bottom, sheet.bottom)];
    const { width, height } = picture.size!;
    const shown = shownSize(page.turn, picture.size!);
    const at = { x: (((left + right) / 2 - sheet.left) / sheet.width) * shown.width, y: (((top + bottom) / 2 - sheet.top) / sheet.height) * shown.height };
    const middle = { 0: at, 90: { x: at.y, y: height - at.x }, 180: { x: width - at.x, y: height - at.y }, 270: { x: width - at.y, y: at.x } }[page.turn];
    return { middle, width: (shown.width * (right - left)) / sheet.width, height: (shown.height * (bottom - top)) / sheet.height };
  };
  /** For those who can't point at the page. */
  const addInMiddle = () => {
    const made = createItem(mode as MakeMode, [inView().middle], style, page, picture.size!, 1);
    const half = rotate({ x: made.w / 2, y: made.h / 2 }, made.angle);
    const { middle } = inView();
    create([{ ...made, x: middle.x - half.x, y: middle.y - half.y }]);
  };
  const place = ({ shape, ratio }: Signature, widest: number) => {
    const { middle, width, height } = inView();
    const w = Math.min(widest, width * 0.6, (height * 0.6) / ratio);
    const angle = turned(0, -page.turn);
    const half = rotate({ x: w / 2, y: (w * ratio) / 2 }, angle);
    const spot = freeSpot(page.items, { x: middle.x - half.x, y: middle.y - half.y, w, h: w * ratio, angle }, picture.size!);
    add({ id: crypto.randomUUID(), ...spot, ...shape });
    setMode('select');
  };
  const sign = (next: Signature) => {
    setSheet(null);
    setSignature(next);
    place(next, next.ratio > 1.5 ? SIGNATURE_WIDTH / next.ratio : SIGNATURE_WIDTH);
  };
  const addPicture = async ([chosen]: File[]) => {
    setProblem(null);
    try {
      const { src, ratio } = await readPicture(chosen!, false);
      place({ shape: { kind: 'image', src }, ratio }, 260);
    } catch (error) {
      setProblem(toAppError(error, chosen!.name));
    }
  };
  const stamp = async (make: Parameters<typeof stampPages>[2], done: string) => {
    setSheet(null);
    setProblem(null);
    try {
      const sizes = await thumbs.sizes(doc);
      commit((all) => stampPages(all, sizes, make, textWidth));
      setSaid(done);
    } catch (error) {
      setProblem(toAppError(error, file.name));
    }
  };
  const restyle = (change: Partial<Style>, tag: string) => {
    setStyle((s) => ({ ...s, ...change }));
    const target = writing ?? item;
    if (!target) return;
    const own = Object.fromEntries(Object.entries(change).flatMap(([k, v]) => (k === 'highlight' ? [['color', v]] : k in target || (k === 'bold' && target.kind === 'text') ? [[k, v]] : [])));
    const next = fitText({ ...target, ...own } as Item);
    if (writing) setWriting(next as TextItem);
    else setItem(next, `${tag} ${target.id}`);
  };
  const copy = () => item && picture.size && add({ ...moveBox(item, { x: 14, y: 14 }, picture.size), id: crypto.randomUUID() });

  const goTo = useCallback((id: string) => {
    setCurrentId(id);
    setSelected(null);
  }, []);
  const reorder = useCallback((ids: string[]) => commit((all) => ids.map((id) => all.find((p) => p.id === id)!), 'reorder'), [commit]);
  const movePage = (by: -1 | 1) => {
    const ids = pages.map((p) => p.id);
    ids.splice(index + by, 0, ids.splice(index, 1)[0]!);
    reorder(ids);
    seal();
    setCurrentId(page.id);
    setSaid(`Now page ${index + by + 1} of ${pages.length}`);
  };
  const removePage = () => {
    setSelected(null);
    setCurrentId((pages[index + 1] ?? pages[index - 1])!.id);
    commit((all) => all.filter((p) => p.id !== page.id));
    setSaid(`Page ${index + 1} removed. ${plural(pages.length - 1, 'page')} left.`);
  };

  // ---- The screen itself
  const onScreen = useOnScreen();
  const dialog = useRef<HTMLDialogElement>(null);
  const showing = useRef(onScreen);
  useLayoutEffect(() => {
    showing.current = onScreen;
    if (!onScreen) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    document.documentElement.classList.add('reading');
    return () => document.documentElement.classList.remove('reading');
  }, [onScreen]);
  useEffect(() => {
    if (!onScreen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('textarea, input:not([type=radio], [type=range], [type=checkbox])')) return; // they have an undo of their own
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const letter = e.key.toLowerCase();
      if (letter !== 'z' && letter !== 'y') return;
      e.preventDefault();
      if (letter === 'y' || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, onScreen]);
  const scroller = useRef<HTMLDivElement>(null);
  const [zoom, setZoom, zoomTo] = usePinch(scroller);

  const inTheWay = useInTheWay(scroller, item, zoom);

  const inputs = `${history.version}|${quality}`;
  const job = useJob(inputs);
  const reason = changed ? undefined : 'Add something, or change a page, first.';
  const payload = { file, pages, quality };
  const estimate = useEstimate(inputs, 'edit', reason || sheet !== 'save' ? null : [payload]);
  const hint = mode !== 'retype' || read?.runs.some(canRetype) ? MODES.find((m) => m.mode === mode)!.hint
    : !read ? 'Reading the text on this page…' : 'There’s no text here that can be changed. If this page is a scan, cover the words with White-out and type on top with Add text.';
  const pickMode = (next: Mode) => {
    setMode(next);
    setSaid('');
    if (next !== 'select') setSelected(null);
  };
  const bar = 'shrink-0 border-line bg-solid px-2';

  const fonts = useMemo(() => ({ thumbs, doc }), [thumbs, doc]);
  return (
    <PageFonts.Provider value={fonts}>
    <dialog ref={dialog} aria-label={`Editing ${file.name}`}
      // Also closed when another screen comes up, which isn't leaving.
      onClose={(e) => { if (e.target === e.currentTarget && showing.current) onClose(); }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget || (!writing && !selected && mode === 'select')) return;
        e.preventDefault(); // Escape puts the tool down first
        write(null);
        setSelected(null);
        setMode('select');
      }}
      className="m-0 size-full max-h-none max-w-none bg-(--base) text-ink outline-none">
      <div className="flex h-full flex-col">
        <header className={cx(bar, 'z-10 flex min-h-15 items-center gap-1 border-b pt-[env(safe-area-inset-top)]')}>
          <IconButton label="Close" onClick={() => dialog.current?.close()}><Glyph name="back" /></IconButton>
          <h1 className="min-w-0 flex-1 truncate px-1 text-lg font-bold" title={file.name}>{file.name}</h1>
          <IconButton label="Undo" aria-disabled={!history.canUndo} onClick={undo}><Glyph name="undo" /></IconButton>
          <IconButton label="Redo" aria-disabled={!history.canRedo} onClick={redo}><Glyph name="redo" /></IconButton>
          <Button variant="primary" className="min-h-11 px-4" onClick={() => setSheet('save')}>Save</Button>
        </header>

        <div className="relative min-h-0 flex-1">
          <div ref={scroller} className="absolute inset-0 overflow-auto overscroll-contain p-2 pb-18 outline-none sm:p-4 sm:pb-18 [container-type:size] [touch-action:pan-x_pan-y]" tabIndex={0} role="region" aria-label="Page view">
            {picture.failed ? <ProblemBox message="This page can’t be shown." hint="You can still turn, move or remove it. To draw on it, try a fresh copy of the file." />
              : picture.size ? (
                <Stage key={page.id} page={page} size={picture.size} url={picture.url} zoom={zoom} mode={mode} style={style} words={words} runs={runs} selected={selected} writing={writing} label={`Page ${index + 1} of ${pages.length}`}
                  onSelect={pick} onRetype={retype} onCreate={create} onErase={erase} onChange={setItem} onRemove={remove} onWrite={write} />
              ) : <p role="status" className="py-24 text-center text-muted">Opening the page…</p>}
          </div>
          {/* Goes to the top when it would cover what's selected, and the corners to pull. */}
          <div className={cx('pointer-events-none absolute inset-x-0 flex justify-center px-2', inTheWay ? 'top-3' : 'bottom-3')}>
            <div role="group" aria-label="Page and zoom" className="pointer-events-auto flex items-center rounded-2xl border border-line bg-solid px-1 shadow-[0_6px_20px_var(--shade)]">
              <IconButton label="Previous page" aria-disabled={index === 0} onClick={() => index > 0 && goTo(pages[index - 1]!.id)}><Glyph name="back" /></IconButton>
              <button type="button" aria-pressed={organising} aria-label={`Page ${index + 1} of ${pages.length}. Organise pages`} title="Organise pages" className="flex min-h-11 items-center gap-1.5 rounded-xl px-2 font-semibold tabular-nums hover:bg-tile-hover" onClick={() => setOrganising(!organising)}>
                <Glyph name="pages" className="size-4.5" /> {index + 1}/{pages.length}
              </button>
              <IconButton label="Next page" aria-disabled={index === pages.length - 1} onClick={() => index < pages.length - 1 && goTo(pages[index + 1]!.id)}><Glyph name="forward" /></IconButton>
              <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line" />
              <IconButton label="Zoom out" aria-disabled={zoom === 1} onClick={() => setZoom(limit(zoom / 1.4))}><Glyph name="minus" /></IconButton>
              <span className="w-11 text-center text-sm tabular-nums" aria-live="polite">{Math.round(zoom * 100)}%</span>
              <IconButton label="Zoom in" aria-disabled={zoom === MAX_ZOOM} onClick={() => setZoom(limit(zoom * 1.4))}><Glyph name="plus" /></IconButton>
            </div>
          </div>
        </div>

        {organising && (
          <section aria-label="Organise pages" className={cx(bar, 'border-t py-1')}>
            <div className="flex items-center">
              <p className="flex-1 px-1 font-semibold">Page {index + 1}</p>
              <IconButton label="Turn page" onClick={() => setPage((p) => ({ ...p, turn: turned(p.turn, 90) }))}><Glyph name="turn" /></IconButton>
              <IconButton label="Move page earlier" aria-disabled={index === 0} onClick={() => index > 0 && movePage(-1)}><Glyph name="back" /></IconButton>
              <IconButton label="Move page later" aria-disabled={index === pages.length - 1} onClick={() => index < pages.length - 1 && movePage(1)}><Glyph name="forward" /></IconButton>
              <IconButton label="Remove page" aria-disabled={pages.length === 1} onClick={() => pages.length > 1 && removePage()}><Glyph name="trash" /></IconButton>
              <IconButton label="Hide pages" onClick={() => setOrganising(false)}><Glyph name="down" /></IconButton>
            </div>
            <PageRail pages={pages} current={page.id} thumbs={thumbs} doc={doc} onSelect={goTo} onReorder={reorder} onDropped={seal} />
          </section>
        )}

        <div className={cx(bar, 'grid grid-cols-[minmax(0,1fr)] items-center gap-1 border-t py-1.5 lg:flex lg:flex-row-reverse')}>
          {problem && <ProblemBox message={problem.message} hint={problem.hint}><Button onClick={() => setProblem(null)}>OK</Button></ProblemBox>}
          <StyleBar mode={mode} item={writing ?? item} style={style} onStyle={restyle} />
          <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-1 sm:flex-nowrap">
            {writing ? (
              <>
                <p className="min-w-0 flex-1 px-1 text-sm text-muted">{lifted ? 'Change the words, or empty the line to remove it.' : 'Type your text.'}</p>
                <Button data-writing variant="primary" className="min-h-11 px-4 text-sm" onClick={() => write(null)}>Done</Button>
              </>
            ) : item ? (
              <>
                <p className="min-w-0 basis-full px-1 text-sm sm:flex-1 sm:basis-0"><span className="sr-only">Selected: </span><b className="font-semibold">{item.kind === 'text' ? 'Text' : describe(item)}:</b> <span className="text-muted">drag to move, pull a corner to size, use the round arrow to turn.</span></p>
                <IconButton label="Smaller" onClick={() => setItem(fitText(zoomItem(item, 1 / 1.1)), `zoom ${item.id}`)}><Glyph name="minus" /></IconButton>
                <IconButton label="Bigger" onClick={() => setItem(fitText(zoomItem(item, 1.1)), `zoom ${item.id}`)}><Glyph name="plus" /></IconButton>
                <IconButton label="Turn a quarter" onClick={() => setItem(turnItem(item, item.angle + 90))}><Glyph name="turn" /></IconButton>
                {item.kind === 'text' && <Button className="min-h-11 px-3 text-sm" onClick={() => setWriting(item)}>Change text</Button>}
                <IconButton label="Copy" onClick={copy}><Glyph name="copy" /></IconButton>
                <IconButton label="Remove" onClick={() => remove(item.id)}><Glyph name="trash" /></IconButton>
              </>
            ) : (
              <>
                <p className="min-w-0 flex-1 px-1 text-sm text-muted">{said || hint}</p>
                {mode !== 'select' && mode !== 'retype' && mode !== 'ink' && mode !== 'erase' && <Button className="min-h-11 px-3 text-sm" disabled={!picture.size} onClick={addInMiddle}>Put it in the middle</Button>}
              </>
            )}
          </div>
        </div>

        <div role="group" aria-label="Editing tools" className={cx(bar, 'flex gap-1 overflow-x-auto border-t pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] xl:justify-center')}>
          {MODES.slice(0, 8).map((m) => <ModeButton key={m.mode} label={m.label} glyph={m.mode as GlyphName} pressed={mode === m.mode} onClick={() => pickMode(m.mode)} />)}
          <ModeButton label="Sign" glyph="sign" disabled={!picture.size} onClick={() => setSheet('sign')} />
          <PictureButton disabled={!picture.size} onFiles={(files) => void addPicture(files)} />
          {MODES.slice(8).map((m) => <ModeButton key={m.mode} label={m.label} glyph={m.mode as GlyphName} pressed={mode === m.mode} onClick={() => pickMode(m.mode)} />)}
          <ModeButton label="More" glyph="more" onClick={() => setSheet('more')} />
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{said}</p>

      {sheet === 'sign' && <SignatureDialog last={signature} onAdd={sign} onClose={() => setSheet(null)} />}
      {sheet === 'save' && (
        <Modal title="Save your PDF" onClose={() => setSheet(null)}>
          <div className="grid gap-5">
            <QualityPicker value={quality} onChange={setQuality} legend="Picture quality" />
            <JobPanel job={job} estimate={estimate} action="Save PDF" disabled={!!reason} reason={reason} zipName="edited.zip" onRun={() => job.run('edit', [payload])} />
          </div>
        </Modal>
      )}
      {sheet === 'more' && (
        <MoreSheet changed={changed} onClose={() => setSheet(null)}
          onNumbers={() => void stamp((i) => ({ text: pageNumber(i, pages.length), size: 11, color: '#171a29', at: 'bottom', stamp: 'number' }), 'Page numbers added. They follow when you move pages. Undo takes them all away.')}
          onWatermark={(text) => void stamp((_, shown) => ({ text, size: Math.min(90, (shown.width * 0.8) / textWidth(text, 1, true)), color: '#171a29', bold: true, opacity: 0.15, at: 'middle', stamp: 'watermark' }), 'Watermark added to every page. Undo takes it away.')}
          onRestart={() => {
            setSheet(null);
            commit(() => newPages(pageCount));
            void clearDraft(draftKey(file));
            setSaid('Back to the original. Undo brings your changes back.');
          }}
          onOpenAnother={onOpenAnother} />
      )}
    </dialog>
    </PageFonts.Provider>
  );
}

function MoreSheet({ changed, onClose, onNumbers, onWatermark, onRestart, onOpenAnother }: { changed: boolean; onClose: () => void; onNumbers: () => void; onWatermark: (text: string) => void; onRestart: () => void; onOpenAnother: () => void }) {
  const [text, setText] = useState('');
  return (
    <Modal title="More" onClose={onClose}>
      <div className="grid gap-3">
        <Button onClick={onNumbers}>Number the pages</Button>
        <form className="grid gap-2 rounded-2xl border border-line p-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onWatermark(text.trim()); }}>
          <TextField label="Watermark on every page" placeholder="For example COPY" maxLength={40} value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={!text.trim()}>Add watermark</Button>
        </form>
        <Button disabled={!changed} onClick={onRestart}>Start again from the original</Button>
        <Button onClick={onOpenAnother}>Open another PDF</Button>
        <p className="text-sm text-muted">Your changes are saved on this device as you go. With a keyboard: Tab to something you’ve added, then use the arrow keys to move it, Shift and arrows to resize, and Delete to remove. Ctrl+Z undoes.</p>
      </div>
    </Modal>
  );
}

const modeButton = 'grid min-h-14 w-17 shrink-0 place-items-center content-center gap-0.5 rounded-xl border border-transparent px-0.5 py-1 text-xs disabled:opacity-55';
function ModeButton({ label, glyph, pressed, ...rest }: { label: string; glyph: GlyphName; pressed?: boolean; disabled?: boolean; onClick: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (pressed) button.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pressed]);
  return (
    <button ref={button} type="button" aria-pressed={pressed} {...rest}
      className={cx(modeButton, pressed ? 'bg-primary font-semibold text-on-primary' : 'hover:bg-tile-hover')}>
      <Glyph name={glyph} /> {label}
    </button>
  );
}
function PictureButton({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled: boolean }): ReactNode {
  return <FileButton bare kinds={['image']} disabled={disabled} onFiles={onFiles} className={cx(modeButton, 'hover:bg-tile-hover')}><Glyph name="picture" /> Picture</FileButton>;
}

/** Whether what's selected reaches the bottom of the view, where the page and zoom buttons are, and leaves the top free. */
function useInTheWay(scroller: React.RefObject<HTMLDivElement | null>, item: Item | null, zoom: number) {
  const [covered, setCovered] = useState(false);
  useLayoutEffect(() => {
    const view = scroller.current!;
    const look = () => {
      const spot = item && view.querySelector(`[data-item="${item.id}"]`)?.getBoundingClientRect();
      const { top, bottom } = view.getBoundingClientRect();
      setCovered(!!spot && spot.bottom > bottom - 64 && spot.top < bottom && spot.top > top + 64);
    };
    look();
    const observer = new ResizeObserver(look);
    observer.observe(view);
    view.addEventListener('scroll', look, { passive: true });
    return () => {
      observer.disconnect();
      view.removeEventListener('scroll', look);
    };
  }, [scroller, item, zoom]);
  return covered;
}

/** Two fingers, or Ctrl and the wheel, zoom and move the page whatever tool is in hand. The spot under them stays put. */
function usePinch(scroller: React.RefObject<HTMLDivElement | null>) {
  const [zoom, setZoom] = useState(1);
  const now = useRef(zoom);
  const fixed = useRef<{ x: number; y: number; across: number; down: number } | null>(null);
  useLayoutEffect(() => {
    now.current = zoom;
    const view = scroller.current!;
    const page = view.querySelector('[data-testid=stage]')?.getBoundingClientRect();
    const spot = fixed.current;
    fixed.current = null;
    if (!page || !spot) return;
    view.scrollLeft += page.left + spot.across * page.width - spot.x;
    view.scrollTop += page.top + spot.down * page.height - spot.y;
  }, [zoom, scroller]);
  /** Keep a spot on screen where it is through the next change. */
  const hold = useCallback((x: number, y: number) => {
    const page = scroller.current!.querySelector('[data-testid=stage]')?.getBoundingClientRect();
    fixed.current = page ? { x, y, across: (x - page.left) / page.width, down: (y - page.top) / page.height } : null;
  }, [scroller]);
  useEffect(() => {
    const view = scroller.current!;
    let pinch: { apart: number; zoom: number; x: number; y: number } | null = null;
    const touch = (e: TouchEvent) => {
      // Something on the page is being dragged. Without this the browser takes the finger for scrolling, and lets go of it.
      const held = view.querySelector<HTMLElement>('[data-held]')?.dataset.held;
      if (held && e.type === 'touchmove' && e.cancelable) e.preventDefault();
      if (e.touches.length !== 2) return void (pinch = null);
      e.preventDefault();
      if (held === 'two') return void (pinch = null); // they're sizing what's selected
      const [a, b] = [e.touches[0]!, e.touches[1]!];
      const at = { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
      const apart = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (!pinch) return void (pinch = { apart, zoom: now.current, ...at });
      view.scrollLeft += pinch.x - at.x;
      view.scrollTop += pinch.y - at.y;
      Object.assign(pinch, at);
      const next = limit(pinch.zoom * (apart / pinch.apart));
      if (next === now.current) return;
      hold(at.x, at.y);
      setZoom(next);
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      hold(e.clientX, e.clientY);
      setZoom((z) => limit(z * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.003))));
    };
    const types = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    for (const type of types) view.addEventListener(type, touch, { passive: false });
    view.addEventListener('wheel', wheel, { passive: false });
    return () => {
      for (const type of types) view.removeEventListener(type, touch);
      view.removeEventListener('wheel', wheel);
    };
  }, [scroller, hold]);
  const zoomTo = (next: number, x: number, y: number) => {
    if (next === zoom) return;
    hold(x, y);
    setZoom(next);
  };
  return [zoom, setZoom, zoomTo] as const;
}

/** The page's own words, read once they're wanted. */
function useWords(thumbs: Thumbnailer, doc: string, src: number, size: Size | null, wanted: boolean): Line[] | null {
  const [state, setState] = useState<{ src: number; lines: Line[] } | null>(null);
  const known = state?.src === src;
  useEffect(() => {
    if (!wanted || !size || known) return;
    let live = true;
    thumbs.text(doc, src).then(({ pieces }) => live && setState({ src, lines: linesOf(pieces, size, (text) => textWidth(text, 1)) }), () => {});
    return () => {
      live = false;
    };
  }, [thumbs, doc, src, size, wanted, known]);
  return known ? state.lines : null;
}

/** The page's own text as lines that can be changed, read once they're wanted. */
function useRuns(thumbs: Thumbnailer, doc: string, src: number, wanted: boolean): PageRuns | null {
  const [state, setState] = useState<{ src: number; read: PageRuns } | null>(null);
  const known = state?.src === src;
  useEffect(() => {
    if (!wanted || known) return;
    let live = true;
    thumbs.runs(doc, src).then((read) => live && setState({ src, read }), () => live && setState({ src, read: { runs: [], shows: 0, fonts: {} } }));
    return () => {
      live = false;
    };
  }, [thumbs, doc, src, wanted, known]);
  return known ? state.read : null;
}

/** A sharp picture of one page, without some of its text, and its size. The size arrives first, so the page can be laid out. */
function usePagePicture(thumbs: Thumbnailer, doc: string, src: number, without: Show[]) {
  const [state, setState] = useState<{ src: number; size: Size | null; url: string | null; failed: boolean }>({ src, size: null, url: null, failed: false });
  useEffect(() => {
    let live = true;
    const set = (change: Partial<typeof state>) => live && setState((s) => ({ ...(s.src === src ? s : { size: null, url: null, failed: false }), src, ...change }));
    thumbs.size(doc, src).then((size) => set({ size }), () => set({ failed: true }));
    thumbs.page(doc, src, 1800, without).then((url) => set({ url }), () => set({ failed: true }));
    return () => {
      live = false;
    };
  }, [thumbs, doc, src, without]);
  return state.src === src ? state : { size: null, url: null, failed: false };
}

/** Save the edit shortly after each change, and at once when the page is being left. */
function useDraft(file: File, pages: EditPage[], changed: boolean) {
  const saver = useMemo(() => new DraftSaver(file), [file]);
  const pending = useRef<EditPage[] | null>(null);
  const last = useRef(pages);
  const saved = useRef(false);
  const flush = useCallback(() => {
    if (pending.current) saver.save(pending.current);
    pending.current = null;
  }, [saver]);
  useEffect(() => {
    if (pages === last.current || (!changed && !saved.current)) return;
    last.current = pages;
    saved.current = true;
    pending.current = pages;
    const timer = setTimeout(flush, 300);
    return () => clearTimeout(timer);
  }, [pages, changed, flush]);
  useEffect(() => {
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
}
