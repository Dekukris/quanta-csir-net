import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DraftSaver } from '../../lib/draft';
import { isChanged, moveBox, newPages, rotate, shownSize, turned, type EditPage, type Item, type Size, type TextItem } from '../../lib/edit';
import { plural } from '../../lib/format';
import { fitText } from '../../lib/measure';
import type { Thumbnailer } from '../../lib/thumbs';
import type { Quality } from '../../lib/types';
import { useHistory } from '../../lib/useHistory';
import { useEstimate, useJob } from '../../lib/useJob';
import { ToolLayout } from '../../tools/ToolLayout';
import { JobPanel } from '../JobPanel';
import { QualityPicker } from '../QualityPicker';
import { Button, cx, Glyph, IconButton, ProblemBox } from '../ui';
import { PageRail } from './PageRail';
import { SIGNATURE_WIDTH, SignatureDialog, type Signature } from './SignatureDialog';
import { createItem, describe, Stage } from './Stage';
import { START, type Mode, type Style } from './style';
import { StyleBar } from './StyleBar';

const MODES: { mode: Mode; label: string; hint: string }[] = [
  { mode: 'select', label: 'Select', hint: 'Tap something you’ve added to move, resize or change it.' },
  { mode: 'text', label: 'Text', hint: 'Tap the page where the text should start.' },
  { mode: 'highlight', label: 'Highlight', hint: 'Drag over the words to highlight.' },
  { mode: 'ink', label: 'Draw', hint: 'Draw on the page with a finger, pen or mouse.' },
  { mode: 'box', label: 'Box', hint: 'Drag on the page to draw a box.' },
  { mode: 'oval', label: 'Oval', hint: 'Drag on the page to draw an oval.' },
  { mode: 'line', label: 'Line', hint: 'Drag on the page to draw a line.' },
  { mode: 'arrow', label: 'Arrow', hint: 'Drag towards what the arrow should point at.' },
];
const ZOOMS = [1, 1.5, 2, 3];

export function Editor({ file, doc, pageCount, thumbs, draft, onClose }: {
  file: File;
  doc: string;
  pageCount: number;
  thumbs: Thumbnailer;
  /** Pages from an earlier session, to carry on with. */
  draft: EditPage[] | null;
  onClose: () => void;
}) {
  const history = useHistory<EditPage[]>(draft ?? newPages(pageCount));
  const { now: pages, commit, seal, undo, redo } = history;
  const [currentId, setCurrentId] = useState(pages[0]!.id);
  const [mode, setMode] = useState<Mode>('select');
  const [style, setStyle] = useState<Style>(START);
  const [selected, setSelected] = useState<string | null>(null);
  const [writing, setWriting] = useState<TextItem | null>(null);
  const [signing, setSigning] = useState(false);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [zoom, setZoom] = useState(1);
  const [quality, setQuality] = useState<Quality>('original');
  const [said, setSaid] = useState('');

  // Undoing can take away the page being shown.
  const lastIndex = useRef(0);
  const found = pages.findIndex((p) => p.id === currentId);
  const index = found >= 0 ? found : Math.min(lastIndex.current, pages.length - 1);
  const page = pages[index]!;
  useEffect(() => {
    lastIndex.current = index;
  });
  const picture = usePagePicture(thumbs, doc, page.src);
  const item = page.items.find((i) => i.id === selected) ?? null;
  const changed = isChanged(pages, pageCount);


  const setPage = (change: (page: EditPage) => EditPage, tag?: string) => commit((all) => all.map((p) => (p.id === page.id ? change(p) : p)), tag);
  // The draft includes text that's still being typed.
  const drafted = useMemo(() => (writing?.text.trim() ? withItem(pages, page.id, writing) : pages), [pages, page.id, writing]);
  useDraft(file, drafted, changed || drafted !== pages || draft !== null);
  const setItem = (next: Item, tag?: string) => setPage((p) => ({ ...p, items: p.items.map((i) => (i.id === next.id ? next : i)) }), tag);
  const add = (next: Item) => {
    setPage((p) => ({ ...p, items: [...p.items, next] }));
    setSelected(next.id);
  };
  const remove = (id: string) => {
    setPage((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
    setSelected(null);
    setSaid('Removed');
  };

  const create = (next: Item) => {
    if (next.kind === 'text') {
      setSelected(null);
      setWriting(next);
      return setMode('select');
    }
    add(next);
    // Drawing and highlighting usually come several at a time. Shapes are placed, then adjusted.
    if (mode === 'ink' || mode === 'highlight') setSelected(null);
    else setMode('select');
  };
  /** Text joins the page when typing stops. An emptied box is taken away. */
  const write = (next: TextItem | null) => {
    if (next) return setWriting(next);
    if (!writing) return;
    setWriting(null);
    const known = page.items.find((i) => i.id === writing.id);
    if (!writing.text.trim()) return known && remove(known.id);
    if (!known) return add(writing);
    if (known !== writing) setItem(writing);
    setSelected(writing.id);
  };
  const middle = () => ({ x: picture.size!.width / 2, y: picture.size!.height / 2 });
  /** For those who can't point at the page. */
  const addInMiddle = () => {
    const made = createItem(mode as Exclude<Mode, 'select'>, [middle()], style, page, picture.size!, 1);
    const half = rotate({ x: made.w / 2, y: made.h / 2 }, made.angle);
    create({ ...made, x: made.x - half.x, y: made.y - half.y });
  };
  const sign = (next: Signature) => {
    setSigning(false);
    setSignature(next);
    const w = Math.min(SIGNATURE_WIDTH, shownSize(page.turn, picture.size!).width * 0.6, next.ratio > 1.5 ? SIGNATURE_WIDTH / next.ratio : Infinity);
    const angle = turned(0, -page.turn);
    const half = rotate({ x: w / 2, y: (w * next.ratio) / 2 }, angle);
    add({ id: crypto.randomUUID(), x: middle().x - half.x, y: middle().y - half.y, w, h: w * next.ratio, angle, ...next.shape });
    setMode('select');
  };
  const restyle = (change: Partial<Style>, tag: string) => {
    setStyle((s) => ({ ...s, ...change }));
    const target = writing ?? item;
    if (!target) return;
    const own = Object.fromEntries(Object.entries(change).flatMap(([k, v]) => (k === 'highlight' ? [['color', v]] : k in target ? [[k, v]] : [])));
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).closest('textarea, input:not([type=radio], [type=range], [type=checkbox]), dialog')) return; // they have an undo of their own
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const letter = e.key.toLowerCase();
      if (letter !== 'z' && letter !== 'y') return;
      e.preventDefault();
      if (letter === 'y' || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const inputs = `${history.version}|${quality}`;
  const job = useJob(inputs);
  const reason = changed ? undefined : 'Add something, or change a page, first.';
  const payload = { file, pages, quality };
  const estimate = useEstimate(inputs, 'edit', reason ? null : [payload]);
  const { hint } = MODES.find((m) => m.mode === mode)!;

  return (
    <ToolLayout
      side={
        <>
          <div>
            <p className="font-semibold break-words">{file.name}</p>
            <p className="text-sm text-muted">{plural(pages.length, 'page')}. Your changes are saved on this device as you go.</p>
            <Button className="mt-3 w-full" onClick={onClose}>Open another PDF</Button>
          </div>
          <QualityPicker value={quality} onChange={setQuality} legend="Picture quality" />
          <JobPanel job={job} estimate={estimate} action="Save PDF" disabled={!!reason} reason={reason} zipName="edited.zip" onRun={() => job.run('edit', [payload])} />
        </>
      }
    >
      <div role="group" aria-label="Editing tools" className="grid grid-cols-5 gap-1 sm:grid-cols-9">
        {MODES.map((m) => (
          <ModeButton key={m.mode} label={m.label} glyph={m.mode === 'select' ? 'select' : m.mode} pressed={mode === m.mode} onClick={() => { setMode(m.mode); if (m.mode !== 'select') setSelected(null); }} />
        ))}
        <ModeButton label="Sign" glyph="sign" disabled={!picture.size} onClick={() => setSigning(true)} />
      </div>
      <StyleBar mode={mode} item={writing ?? item} style={style} onStyle={restyle} />
      <div className="flex min-h-12 flex-wrap items-center gap-2">
        {item ? (
          <>
            <p className="min-w-0 flex-1 truncate text-sm"><span className="text-muted">Selected: </span>{describe(item)}</p>
            {item.kind === 'text' && <Button onClick={() => setWriting(item)}>Change text</Button>}
            <Button onClick={copy}>Copy</Button>
            <Button onClick={() => remove(item.id)}>Remove</Button>
          </>
        ) : (
          <>
            <p className="min-w-0 flex-[1_1_14rem] text-sm text-muted">{hint}</p>
            {mode !== 'select' && mode !== 'ink' && <Button disabled={!picture.size} onClick={addInMiddle}>Put it in the middle</Button>}
          </>
        )}
      </div>

      <div className="relative max-h-[78dvh] overflow-auto rounded-2xl border border-line bg-tile p-2 sm:p-3" tabIndex={0} role="region" aria-label="Page view">
        {picture.failed ? <ProblemBox message="This page can’t be shown." hint="You can still turn, move or remove it. To draw on it, try a fresh copy of the file." />
          : picture.size ? (
            <Stage key={page.id} page={page} size={picture.size} url={picture.url} zoom={zoom} mode={mode} style={style} selected={selected} writing={writing} label={`Page ${index + 1} of ${pages.length}`}
              onSelect={setSelected} onCreate={create} onChange={setItem} onRemove={remove} onWrite={write} />
          ) : <p role="status" className="py-24 text-center text-muted">Opening the page…</p>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex">
          <IconButton label="Undo" aria-disabled={!history.canUndo} onClick={undo}><Glyph name="undo" /></IconButton>
          <IconButton label="Redo" aria-disabled={!history.canRedo} onClick={redo}><Glyph name="redo" /></IconButton>
        </div>
        <div className="flex items-center">
          <IconButton label="Zoom out" aria-disabled={zoom === ZOOMS[0]} onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)]!)}><Glyph name="minus" /></IconButton>
          <span className="w-12 text-center text-sm tabular-nums" aria-live="polite">{zoom * 100}%</span>
          <IconButton label="Zoom in" aria-disabled={zoom === ZOOMS.at(-1)} onClick={() => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)]!)}><Glyph name="plus" /></IconButton>
        </div>
        <div className="flex">
          <IconButton label="Turn page" onClick={() => setPage((p) => ({ ...p, turn: turned(p.turn, 90) }))}><Glyph name="turn" /></IconButton>
          <IconButton label="Move page earlier" aria-disabled={index === 0} onClick={() => index > 0 && movePage(-1)}><Glyph name="back" /></IconButton>
          <IconButton label="Move page later" aria-disabled={index === pages.length - 1} onClick={() => index < pages.length - 1 && movePage(1)}><Glyph name="forward" /></IconButton>
          <IconButton label="Remove page" aria-disabled={pages.length === 1} onClick={() => pages.length > 1 && removePage()}><Glyph name="trash" /></IconButton>
        </div>
      </div>
      <PageRail pages={pages} current={page.id} thumbs={thumbs} doc={doc} onSelect={goTo} onReorder={reorder} onDropped={seal} />
      <p className="sr-only" aria-live="polite">{said}</p>
      <p className="text-sm text-muted max-sm:hidden">With the keyboard: Tab to something you’ve added, then use the arrow keys to move it, Shift and arrows to resize, and Delete to remove. Ctrl+Z undoes.</p>
      {signing && <SignatureDialog last={signature} onAdd={sign} onClose={() => setSigning(false)} />}
    </ToolLayout>
  );
}

/** Replace an item, or add it if it's new. */
const withItem = (pages: EditPage[], pageId: string, item: Item) => pages.map((p) =>
  (p.id !== pageId ? p : { ...p, items: p.items.some((i) => i.id === item.id) ? p.items.map((i) => (i.id === item.id ? item : i)) : [...p.items, item] }));

function ModeButton({ label, glyph, pressed, ...rest }: { label: string; glyph: Parameters<typeof Glyph>[0]['name']; pressed?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={pressed} {...rest}
      className={cx('grid min-h-14 min-w-0 place-items-center content-center gap-0.5 rounded-xl border px-0.5 text-xs disabled:opacity-55', pressed ? 'border-primary bg-primary font-semibold text-on-primary' : 'border-line bg-tile hover:bg-tile-hover')}>
      <Glyph name={glyph} /> {label}
    </button>
  );
}

/** A sharp picture of one page, and its size. The size arrives first, so the page can be laid out. */
function usePagePicture(thumbs: Thumbnailer, doc: string, src: number) {
  const [state, setState] = useState<{ src: number; size: Size | null; url: string | null; failed: boolean }>({ src, size: null, url: null, failed: false });
  useEffect(() => {
    let live = true;
    const set = (change: Partial<typeof state>) => live && setState((s) => ({ ...(s.src === src ? s : { size: null, url: null, failed: false }), src, ...change }));
    thumbs.size(doc, src).then((size) => set({ size }), () => set({ failed: true }));
    thumbs.page(doc, src, 1800).then((url) => set({ url }), () => set({ failed: true }));
    return () => {
      live = false;
    };
  }, [thumbs, doc, src]);
  return state.src === src ? state : { size: null, url: null, failed: false };
}

/** Save the edit shortly after each change, and at once when the page is being left. */
function useDraft(file: File, pages: EditPage[], worthSaving: boolean) {
  const saver = useMemo(() => new DraftSaver(file), [file]);
  const pending = useRef<EditPage[] | null>(null);
  const first = useRef(pages);
  const flush = useCallback(() => {
    if (pending.current) saver.save(pending.current);
    pending.current = null;
  }, [saver]);
  useEffect(() => {
    if (pages === first.current || !worthSaving) return;
    first.current = [];
    pending.current = pages;
    const timer = setTimeout(flush, 300);
    return () => clearTimeout(timer);
  }, [pages, worthSaving, flush]);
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
