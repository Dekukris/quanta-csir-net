import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { boxAround, keepsShape, LINE_HEIGHT, moveBox, cssFont, resizeItem, rotate, shownSize, turned, turnItem, turnTransform, zoomItem, type Corner, type EditPage, type Item, type Size, type TextItem } from '../../lib/edit';
import { fitText } from '../../lib/measure';
import type { TextRun } from '../../lib/processors/textRuns';
import type { Point } from '../../lib/types';
import { between, type Line } from '../../lib/words';
import { ItemView } from './ItemView';
import { useOwnFamily } from './pageFonts';
import { isWordMode, KIND_NAMES, type MakeMode, type Mode, type Style, type WordMode } from './style';

interface Drag { doing: 'move' | 'resize' | 'turn'; corner: Corner; item: Item; start: Point; by: Point; moved: boolean; wasSelected: boolean }
/** Two fingers on what's selected: where they started, and where they are. */
interface Pinch { doing: 'pinch'; item: Item; from: [Point, Point]; to: [Point, Point]; ids: [number, number] }
type Live = { doing: 'create'; points: Point[] } | { doing: 'erase'; id: string; at: Point } | Drag | Pinch;

/** How far the turning handle stands off, in screen pixels. */
const STALK = 34;
const CORNERS: Corner[] = [{ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
const direction = (from: Point, to: Point) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
/** Straight and halfway angles are easy to hit. */
const settle = (angle: number) => {
  const near = Math.round(angle / 45) * 45;
  return Math.abs(angle - near) < 4 ? near : angle;
};
const middleOf = (item: Item): Point => {
  const half = rotate({ x: item.w / 2, y: item.h / 2 }, item.angle);
  return { x: item.x + half.x, y: item.y + half.y };
};
const TAP = 4; // screen pixels a finger can slip and still count as a tap

/** The eraser's size on screen, from its middle to its edge. */
const RUBBER = 12;
const HANDY: Record<Exclude<MakeMode, 'ink' | 'text' | 'date'>, [number, number]> = {
  highlight: [160, 18], underline: [160, 18], strike: [160, 18], tick: [14, 14], cross: [12, 12], dot: [8, 8], cover: [160, 20], box: [140, 90], oval: [140, 90], line: [140, 0], arrow: [140, 0],
};

/** Make an item from a drag on the page. A tap makes one of a handy size. */
export function createItem(mode: MakeMode, points: Point[], style: Style, page: EditPage, size: Size, scale: number): Item {
  const id = crypto.randomUUID();
  const first = points[0]!;
  const last = points.at(-1)!;
  const { color, width, fill, bold } = style;
  const writes = mode === 'text' || mode === 'date';
  if (mode === 'ink') {
    const { inside, ...box } = boxAround(points, page.turn);
    return { id, ...box, kind: 'ink', color, width, strokes: [inside] };
  }
  const tapped = Math.hypot(last.x - first.x, last.y - first.y) * scale < TAP * 2;
  const shown = shownSize(page.turn, size);
  const [w, h] = writes ? [Math.min(220, shown.width * 0.5), 20] : HANDY[mode as keyof typeof HANDY];
  if (mode === 'tick' || mode === 'cross' || mode === 'dot') {
    // Form marks land with their middle where it was tapped, and keep their proportions when dragged.
    const by = tapped ? 1 : Math.max(0.6, Math.max(Math.abs(last.x - first.x), Math.abs(last.y - first.y)) / Math.max(w, h));
    const angle = turned(0, -page.turn);
    const middle = tapped ? first : { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
    const half = rotate({ x: (w * by) / 2, y: (h * by) / 2 }, angle);
    const box = { x: middle.x - half.x, y: middle.y - half.y, w: w * by, h: h * by, angle };
    return mode === 'dot' ? { id, ...box, kind: 'oval', color, width, fill: true } : { id, ...box, kind: mode, color, width };
  }
  const end = tapped ? { x: first.x + rotate({ x: w, y: h }, turned(0, -page.turn)).x, y: first.y + rotate({ x: w, y: h }, turned(0, -page.turn)).y } : last;
  const { inside, ...box } = boxAround([first, end], page.turn);
  if (writes) {
    // Keep it on the page when it's started near the right edge.
    const x = rotate(box, page.turn).x + (page.turn === 180 ? size.width : page.turn === 90 ? size.height : 0);
    const room = shown.width - x - 4;
    return { id, ...box, w: Math.max(40, Math.min(box.w, room)), kind: 'text', ...(mode === 'date' ? { text: today(), lines: [today()] } : { text: '', lines: [''] }), size: style.size, h: style.size * LINE_HEIGHT, color, ...(bold && { bold }) };
  }
  if (mode === 'highlight') return { id, ...box, kind: 'highlight', color: style.highlight };
  if (mode === 'underline' || mode === 'strike') return { id, ...box, kind: mode, color, width: Math.min(width, 3) };
  if (mode === 'cover') return { id, ...box, kind: 'box', color: '#ffffff', width, fill: true };
  if (mode === 'box' || mode === 'oval') return { id, ...box, kind: mode, color, width, fill };
  return { id, ...box, kind: 'line', color, width, arrow: mode === 'arrow', from: inside[0]!, to: inside[1]! };
}

const today = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Mark the words between two points, one item for each line of them. Null where there's no text to follow. */
export function markWords(mode: WordMode, lines: Line[], from: Point, to: Point, style: Style): Item[] | null {
  return between(lines, from, to)?.map((spot): Item => {
    const box = { id: crypto.randomUUID(), ...spot, angle: 0 as const };
    return mode === 'highlight' ? { ...box, kind: mode, color: style.highlight } : { ...box, kind: mode, color: style.color, width: Math.max(0.8, Math.min(style.width, spot.h * 0.09)) };
  }) ?? null;
}

export function describe(item: Item) {
  return item.kind === 'text' ? `Text: ${item.text}` : item.kind === 'line' && item.arrow ? 'Arrow' : item.kind === 'box' && item.fill && item.color === '#ffffff' ? 'Cover' : KIND_NAMES[item.kind];
}

/** The page being edited. Everything is drawn in points, in the page's own frame. */
export function Stage({ page, size, url, zoom, mode, style, words, runs, spots, selected, writing, caret, label, onSelect, onRetype, onCreate, onErase, onChange, onRemove, onWrite }: {
  page: EditPage;
  size: Size;
  /** Picture of the page; null while it's being drawn. */
  url: string | null;
  zoom: number;
  mode: Mode;
  style: Style;
  /** The page's own text, once it has been read. */
  words: Line[] | null;
  /** The page's own lines of text that can be changed, while that tool is in hand. */
  runs: TextRun[];
  /** The page's own pictures that are where they always were. */
  spots: Item[];
  selected: string | null;
  /** The text box being typed in. It isn't part of the page until it's finished. */
  writing: TextItem | null;
  /** Where typing starts in it. At the end if it isn't given. */
  caret: number | null;
  label: string;
  onSelect: (id: string | null) => void;
  /** `spot` is where the line is on screen, and `along` how far along it was tapped, as a share of its width. */
  onRetype: (run: TextRun, spot: DOMRect, along: number) => void;
  onCreate: (items: Item[]) => void;
  /** `gesture` is the same for one stroke of the eraser. */
  onErase: (at: Point, reach: number, gesture: string) => void;
  /** Changes with the same tag are undone together. */
  onChange: (item: Item, tag?: string) => void;
  onRemove: (id: string) => void;
  onWrite: (item: TextItem | null) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<SVGGElement>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setFrameWidth(entry!.contentRect.width));
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  const first = useRef(0); // the finger that came first
  const shown = shownSize(page.turn, size);
  /** One of the PDF's own pictures is drawn as an item while it's selected. */
  const items = [...page.items, ...spots.filter((s) => s.id === selected)];
  /** Screen pixels per point. */
  const scale = frameWidth / shown.width || 1;

  const at = (e: { clientX: number; clientY: number }): Point => {
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(layer.current!.getScreenCTM()!.inverse());
    return { x, y };
  };
  const inPage = (p: Point) => ({ x: Math.min(size.width, Math.max(0, p.x)), y: Math.min(size.height, Math.max(0, p.y)) });

  const make = (points: Point[]) =>
    (isWordMode(mode) && words && markWords(mode, words, points[0]!, points.at(-1)!, style)) || [createItem(mode as MakeMode, points, style, page, size, scale)];

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!e.isPrimary) {
      // A second finger means they're zooming, not drawing. With something under the first one, it's that they want to size.
      if (live?.doing !== 'move' || !first.current) return setLive(null);
      e.currentTarget.setPointerCapture(e.pointerId);
      const from: [Point, Point] = [{ x: live.start.x + live.by.x, y: live.start.y + live.by.y }, at(e)];
      frame.current!.dataset.held = 'two';
      return setLive({ doing: 'pinch', item: changed(live), from, to: from, ids: [first.current, e.pointerId] });
    }
    first.current = e.pointerId;
    delete frame.current!.dataset.held;
    if (e.button !== 0) return;
    if (mode === 'erase') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const now = { doing: 'erase' as const, id: crypto.randomUUID(), at: at(e) };
      onErase(now.at, RUBBER / scale, now.id);
      return setLive(now);
    }
    if (mode !== 'select' && mode !== 'retype') {
      e.currentTarget.setPointerCapture(e.pointerId);
      return setLive({ doing: 'create', points: [inPage(at(e))] });
    }
    const target = e.target as Element;
    if (target.closest('[data-spot]')) return; // the first tap picks it, so that scrolling still works over it
    const item = items.find((i) => i.id === target.closest('[data-item]')?.getAttribute('data-item'));
    if (!item) return onSelect(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    target.closest<SVGElement>('[data-item]')?.focus({ preventScroll: true });
    onSelect(item.id);
    frame.current!.dataset.held = 'one';
    const handle = target.closest<SVGElement>('[data-handle]')?.dataset.handle;
    const corner = { x: Number(handle?.[0] ?? 1), y: Number(handle?.[1] ?? 1) };
    setLive({ doing: handle === 'turn' ? 'turn' : handle ? 'resize' : 'move', corner, item, start: at(e), by: { x: 0, y: 0 }, moved: false, wasSelected: item.id === selected });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (live?.doing === 'pinch') {
      const finger = live.ids.indexOf(e.pointerId);
      const p = at(e);
      // Both fingers can move before the next draw, so build on what the other one did.
      if (finger >= 0) setLive((now) => (now?.doing === 'pinch' ? { ...now, to: finger ? [now.to[0], p] : [p, now.to[1]] } : now));
      return;
    }
    if (!live || !e.isPrimary) return;
    if (live.doing === 'erase') {
      const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const event of events.length ? events : [e]) onErase(at(event), RUBBER / scale, live.id);
      return setLive({ ...live, at: at(e) });
    }
    if (live.doing === 'create') {
      const events = mode === 'ink' ? (e.nativeEvent.getCoalescedEvents?.() ?? []) : [];
      const points = (events.length ? events : [e]).map((event) => inPage(at(event)));
      return setLive((now) => (now?.doing === 'create' ? { ...now, points: mode === 'ink' ? [...now.points, ...points] : [now.points[0]!, points.at(-1)!] } : now));
    }
    const p = at(e);
    const by = { x: p.x - live.start.x, y: p.y - live.start.y };
    setLive({ ...live, by, moved: live.moved || Math.hypot(by.x, by.y) * scale > TAP });
  };
  const changed = (now: Drag | Pinch): Item => {
    const { item } = now;
    if (now.doing === 'pinch') {
      const [[a, b], [c, d]] = [now.from, now.to];
      const apart = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const by = { x: (c.x + d.x - a.x - b.x) / 2, y: (c.y + d.y - a.y - b.y) / 2 };
      const sized = zoomItem(item, Math.hypot(d.x - c.x, d.y - c.y) / apart);
      return fitText(moveBox(turnItem(sized, settle(item.angle + direction(c, d) - direction(a, b))), by, size));
    }
    if (!now.moved) return item;
    if (now.doing === 'move') return moveBox(item, now.by, size);
    if (now.doing === 'resize') return fitText(resizeItem(item, now.by, now.corner));
    const middle = middleOf(item);
    return turnItem(item, settle(item.angle + direction(middle, { x: now.start.x + now.by.x, y: now.start.y + now.by.y }) - direction(middle, now.start)));
  };
  const up = () => {
    delete frame.current!.dataset.held;
    setLive(null);
    if (!live) return;
    if (live.doing === 'create') return onCreate(make(live.points));
    if (live.doing === 'erase') return;
    if (live.doing === 'pinch') return onChange(changed(live));
    if (live.moved) onChange(changed(live));
    else if (live.wasSelected && live.doing === 'move' && live.item.kind === 'text') onWrite(live.item);
  };

  const key = (item: Item) => (e: KeyboardEvent) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      frame.current?.focus();
      return onRemove(item.id);
    }
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
      e.preventDefault();
      onSelect(item.id);
      if (item.kind === 'text') onWrite(item);
      return;
    }
    const step = e.altKey ? 1 : 5;
    const by = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }[e.key];
    if (!by) return;
    e.preventDefault();
    onSelect(item.id);
    // Arrows follow the screen, whichever way the page is turned. Pictures only grow along their longer side.
    if (!e.shiftKey) return onChange(moveBox(item, rotate(by, turned(0, -page.turn)), size), `move ${item.id}`);
    const whole = keepsShape(item);
    const grow = whole ? { x: by.x + by.y, y: by.x + by.y } : by;
    onChange(fitText(resizeItem(item, rotate(grow, item.angle))), `resize ${item.id}`);
  };

  const preview = ((): Item[] => {
    if (live?.doing !== 'create' || (mode !== 'ink' && live.points.length < 2)) return [];
    // A text box has nothing to show yet, so show where it will be.
    if (mode === 'text' || mode === 'date') return [createItem('box', live.points, { ...style, color: '#1d4fc4', width: 1.5 / scale, fill: false }, page, size, scale)];
    return make(live.points);
  })();
  return (
    <div
      ref={frame}
      role="group"
      aria-label={label}
      tabIndex={-1}
      className="relative mx-auto bg-white shadow-lg outline-none"
      style={{ width: `calc(min(100%, max(${(shown.width / shown.height) * 100}cqh, 36rem)) * ${zoom})`, aspectRatio: `${shown.width} / ${shown.height}` }}
      data-testid="stage"
    >
      <svg
        viewBox={`0 0 ${shown.width} ${shown.height}`}
        className="absolute inset-0 size-full select-none"
        style={{ touchAction: mode === 'select' || mode === 'retype' ? 'pan-x pan-y' : 'none', cursor: mode === 'select' || mode === 'retype' ? 'default' : mode === 'text' ? 'text' : mode === 'erase' ? 'none' : 'crosshair' }}
        onPointerDown={down}
        // Phones send this after the tap is over, which would take the focus from a text box that just opened.
        onMouseDown={(e) => e.preventDefault()}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          delete frame.current!.dataset.held;
          setLive(null);
        }}
      >
        <g ref={layer} transform={turnTransform(page.turn, size)} style={{ isolation: 'isolate' }}>
          {/* Also gives the layer its full size, so that positions are right before the picture arrives. */}
          <rect width={size.width} height={size.height} fill="#fff" />
          {url && <image href={url} width={size.width} height={size.height} preserveAspectRatio="none" data-testid="page-picture" />}
          {mode === 'select' && spots.map((spot) => spot.id !== selected && (
            <rect key={spot.id} data-spot={spot.id} role="button" tabIndex={0} aria-label="Picture in the PDF" data-testid="spot" className="spot" width={spot.w} height={spot.h}
              transform={`translate(${spot.x} ${spot.y}) rotate(${spot.angle})`} vectorEffect="non-scaling-stroke" onClick={() => onSelect(spot.id)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onSelect(spot.id);
                requestAnimationFrame(() => layer.current?.querySelector<SVGElement>(`[data-item="${spot.id}"]`)?.focus());
              }} />
          ))}
          {items.map((saved) => {
            if (saved.id === writing?.id) return null;
            const item = live && 'item' in live && live.item.id === saved.id ? changed(live) : saved;
            const active = saved.id === selected;
            const pad = 4 / scale;
            const turnable = item.kind !== 'highlight' && item.kind !== 'underline' && item.kind !== 'strike';
            const loose = item.kind === 'line' || item.kind === 'ink' || item.w * scale < 30 ? 12 / scale : 0; // thin things need a bigger target
            return (
              <g
                key={saved.id}
                data-item={saved.id}
                data-testid="item"
                role="button"
                tabIndex={0}
                aria-pressed={active}
                aria-label={describe(item)}
                transform={`translate(${item.x} ${item.y}) rotate(${item.angle})`}
                style={{ pointerEvents: mode === 'select' || (mode === 'retype' && item.kind === 'text') ? 'all' : 'none', touchAction: 'none', cursor: 'move', mixBlendMode: item.kind === 'highlight' ? 'multiply' : undefined }}
                className="item outline-none"
                onKeyDown={key(saved)}
              >
                <ItemView item={item} />
                <rect className="ring" x={-pad - loose} y={-pad - loose} width={item.w + 2 * (pad + loose)} height={item.h + 2 * (pad + loose)}
                  fill="transparent" stroke={active ? '#1d4fc4' : 'none'} strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                {active && mode === 'select' && (
                  <>
                    {turnable && <TurnHandle item={item} size={size} scale={scale} gap={pad + loose} />}
                    {/* Something small keeps one corner, or there'd be nothing left to move it by. */}
                    {CORNERS.slice(0, Math.min(item.w, item.h) * scale < 64 ? 1 : 4).map(({ x, y }) => (
                      <g key={`${x}${y}`} data-handle={`${x}${y}`} transform={`translate(${x ? item.w + pad + loose : -pad - loose} ${y ? item.h + pad + loose : -pad - loose})`} style={{ cursor: x === y ? 'nwse-resize' : 'nesw-resize' }} data-testid={x && y ? 'handle' : `handle-${x}${y}`}>
                        <circle r={22 / scale} fill="transparent" />
                        <circle r={8 / scale} fill="#fff" stroke="#1d4fc4" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                      </g>
                    ))}
                  </>
                )}
              </g>
            );
          })}
          {mode === 'retype' && runs.map((run) => (
            <rect key={run.shows[0]![0]} role="button" tabIndex={0} aria-label={`Change text: ${run.text}`} data-testid="run" className="run"
              x={-2} y={-run.size} width={run.width + 4} height={run.size * 1.3} transform={`translate(${run.x} ${run.y}) rotate(${run.angle})`}
              vectorEffect="non-scaling-stroke" onClick={(e) => onRetype(run, e.currentTarget.getBoundingClientRect(), rotate({ x: at(e).x - run.x, y: at(e).y - run.y }, -run.angle).x / run.width)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onRetype(run, e.currentTarget.getBoundingClientRect(), 1);
              }} />
          ))}
          {preview.map((item, i) => <g key={i} transform={`translate(${item.x} ${item.y}) rotate(${item.angle})`} pointerEvents="none"><ItemView item={item} /></g>)}
          {live?.doing === 'erase' && <circle cx={live.at.x} cy={live.at.y} r={RUBBER / scale} fill="rgb(255 255 255 / 0.6)" stroke="#171a29" strokeWidth="1.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        </g>
      </svg>
      {writing && <Writer key={writing.id} item={writing} caret={caret} page={page} size={size} scale={scale} onWrite={onWrite} onDone={() => onWrite(null)} />}
    </div>
  );
}

/** Something to read a colour on, over what's already on the page. */
const paper = (color: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number];
  return r * 0.3 + g * 0.6 + b * 0.1 > 170 ? 'rgb(23 26 41 / 0.92)' : 'rgb(255 255 255 / 0.94)';
};

/** Stands above the item, or below it where there's no room. */
function TurnHandle({ item, size, scale, gap }: { item: Item; size: Size; scale: number; gap: number }) {
  const reach = STALK / scale + gap;
  const top = rotate({ x: item.w / 2, y: -reach }, item.angle);
  const [x, y] = [item.x + top.x, item.y + top.y];
  const below = x < 0 || y < 0 || x > size.width || y > size.height;
  const [near, far] = below ? [item.h + gap, item.h + reach] : [-gap, -reach];
  return (
    <g data-handle="turn" data-testid="turn-handle" style={{ cursor: 'grab' }}>
      <path d={`M${item.w / 2} ${near}V${far}`} stroke="#1d4fc4" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <circle cx={item.w / 2} cy={far} r={22 / scale} fill="transparent" />
      <g transform={`translate(${item.w / 2} ${far}) scale(${1 / scale})`}>
        <circle r="13" fill="#1d4fc4" stroke="#fff" strokeWidth="2" />
        <path d="M5.500-5.500v4h-4M5.500-1.500a6 6 0 1 0 .3 4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  );
}

/** Typing happens in a real text field laid over the page, which brings the phone's keyboard and spell checking. */
function Writer({ item, caret, page, size, scale, onWrite, onDone }: { item: TextItem; caret: number | null; page: EditPage; size: Size; scale: number; onWrite: (item: TextItem) => void; onDone: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const begin = useRef(caret ?? item.text.length);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(begin.current, begin.current);
    // The keyboard takes half of a phone's screen, and what's being typed must stay in the other half.
    const keyboard = () => field.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const view = window.visualViewport;
    window.addEventListener('resize', keyboard);
    view?.addEventListener('resize', keyboard);
    return () => {
      window.removeEventListener('resize', keyboard);
      view?.removeEventListener('resize', keyboard);
    };
  }, []);
  // Finished once they move on to anything but the text's own settings.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    const movedOn = (e: Event) => {
      const target = e.target as Element;
      if (target.closest?.('[data-writing]')) return;
      // Pressing a colour first moves the focus to the area around both, which isn't moving on.
      if (e.type === 'focusin' && target.contains(field.current)) return;
      done.current();
    };
    const hidden = () => document.hidden && done.current();
    const events = ['pointerdown', 'focusin'] as const;
    events.forEach((type) => document.addEventListener(type, movedOn, true));
    document.addEventListener('visibilitychange', hidden);
    return () => {
      events.forEach((type) => document.removeEventListener(type, movedOn, true));
      document.removeEventListener('visibilitychange', hidden);
    };
  }, []);
  const { style, family } = cssFont(item);
  const own = useOwnFamily(item.bold === (item.font?.bold || undefined) ? item.font : undefined);
  const corner = rotate(item, page.turn);
  const x = corner.x + (page.turn === 90 ? size.height : page.turn === 180 ? size.width : 0);
  const y = corner.y + (page.turn === 180 ? size.height : page.turn === 270 ? size.width : 0);
  return (
    <textarea
      ref={field}
      data-writing
      aria-label="Text on the page"
      value={item.text}
      onChange={(e) => onWrite(fitText({ ...item, text: e.target.value }))}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault(); // or it would go on to the editor
        onDone();
      }}
      className="absolute top-0 left-0 resize-none scroll-my-16 overflow-hidden border-0 bg-transparent p-0 outline-2 outline-offset-4 outline-[#1d4fc4] outline-dashed"
      style={{
        // The PDF's own words aren't in a box, so there's room to go on typing.
        ...(item.font ? { width: (item.lines.length > 1 ? item.font.room : item.w * 1.2 + item.size * 2) * scale, background: paper(item.color), whiteSpace: item.lines.length > 1 ? 'pre-wrap' : 'pre' } : { width: item.w * scale + 1 }), height: item.h * scale, color: item.color, caretColor: '#1d4fc4',
        font: `${own ? '' : style}${item.size * scale}px/${LINE_HEIGHT} ${own ? `"${own}", ` : ''}${family}`, transformOrigin: '0 0',
        transform: `translate(${x * scale}px, ${y * scale}px) rotate(${item.angle + page.turn}deg)`,
      }}
    />
  );
}
