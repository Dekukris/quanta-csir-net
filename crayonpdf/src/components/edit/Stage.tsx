import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { boxAround, FONT, keepsShape, LINE_HEIGHT, moveBox, resizeItem, rotate, shownSize, turned, turnTransform, type EditPage, type Item, type Size, type TextItem } from '../../lib/edit';
import { fitText } from '../../lib/measure';
import type { Point } from '../../lib/types';
import { between, type Line } from '../../lib/words';
import { ItemView } from './ItemView';
import { isWordMode, KIND_NAMES, type MakeMode, type Mode, type Style, type WordMode } from './style';

interface Drag { doing: 'move' | 'resize'; item: Item; start: Point; by: Point; moved: boolean; wasSelected: boolean }
type Live = { doing: 'create'; points: Point[] } | { doing: 'erase'; id: string; at: Point } | Drag;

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
export function Stage({ page, size, url, zoom, mode, style, words, selected, writing, label, onSelect, onCreate, onErase, onChange, onRemove, onWrite }: {
  page: EditPage;
  size: Size;
  /** Picture of the page; null while it's being drawn. */
  url: string | null;
  zoom: number;
  mode: Mode;
  style: Style;
  /** The page's own text, once it has been read. */
  words: Line[] | null;
  selected: string | null;
  /** The text box being typed in. It isn't part of the page until it's finished. */
  writing: TextItem | null;
  label: string;
  onSelect: (id: string | null) => void;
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
  const shown = shownSize(page.turn, size);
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
    if (!e.isPrimary) return setLive(null); // a second finger means they're zooming, not drawing
    if (e.button !== 0) return;
    if (mode === 'erase') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const now = { doing: 'erase' as const, id: crypto.randomUUID(), at: at(e) };
      onErase(now.at, RUBBER / scale, now.id);
      return setLive(now);
    }
    if (mode !== 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      return setLive({ doing: 'create', points: [inPage(at(e))] });
    }
    const target = e.target as Element;
    const item = page.items.find((i) => i.id === target.closest('[data-item]')?.getAttribute('data-item'));
    if (!item) return onSelect(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    target.closest<SVGElement>('[data-item]')?.focus({ preventScroll: true });
    onSelect(item.id);
    setLive({ doing: target.closest('[data-handle]') ? 'resize' : 'move', item, start: at(e), by: { x: 0, y: 0 }, moved: false, wasSelected: item.id === selected });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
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
  const changed = (now: Drag) =>
    !now.moved ? now.item : now.doing === 'move' ? moveBox(now.item, now.by, size) : fitText(resizeItem(now.item, now.by));
  const up = () => {
    setLive(null);
    if (!live) return;
    if (live.doing === 'create') return onCreate(make(live.points));
    if (live.doing === 'erase') return;
    if (live.moved) onChange(changed(live));
    else if (live.wasSelected && live.item.kind === 'text') onWrite(live.item);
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
        style={{ touchAction: mode === 'select' ? 'pan-x pan-y' : 'none', cursor: mode === 'select' ? 'default' : mode === 'text' ? 'text' : mode === 'erase' ? 'none' : 'crosshair' }}
        onPointerDown={down}
        // Phones send this after the tap is over, which would take the focus from a text box that just opened.
        onMouseDown={(e) => e.preventDefault()}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setLive(null)}
      >
        <g ref={layer} transform={turnTransform(page.turn, size)} style={{ isolation: 'isolate' }}>
          {/* Also gives the layer its full size, so that positions are right before the picture arrives. */}
          <rect width={size.width} height={size.height} fill="#fff" />
          {url && <image href={url} width={size.width} height={size.height} preserveAspectRatio="none" data-testid="page-picture" />}
          {page.items.map((saved) => {
            if (saved.id === writing?.id) return null;
            const item = live && 'item' in live && live.item.id === saved.id ? changed(live) : saved;
            const active = saved.id === selected;
            const pad = 4 / scale;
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
                style={{ pointerEvents: mode === 'select' ? 'all' : 'none', touchAction: 'none', cursor: 'move', mixBlendMode: item.kind === 'highlight' ? 'multiply' : undefined }}
                className="item outline-none"
                onKeyDown={key(saved)}
              >
                <ItemView item={item} />
                <rect className="ring" x={-pad - loose} y={-pad - loose} width={item.w + 2 * (pad + loose)} height={item.h + 2 * (pad + loose)}
                  fill="transparent" stroke={active ? '#1d4fc4' : 'none'} strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
                {active && mode === 'select' && (
                  <g data-handle transform={`translate(${item.w + pad + loose} ${item.h + pad + loose})`} style={{ cursor: 'nwse-resize' }} data-testid="handle">
                    <circle r={22 / scale} fill="transparent" />
                    <circle r={8 / scale} fill="#fff" stroke="#1d4fc4" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                  </g>
                )}
              </g>
            );
          })}
          {preview.map((item, i) => <g key={i} transform={`translate(${item.x} ${item.y}) rotate(${item.angle})`} pointerEvents="none"><ItemView item={item} /></g>)}
          {live?.doing === 'erase' && <circle cx={live.at.x} cy={live.at.y} r={RUBBER / scale} fill="rgb(255 255 255 / 0.6)" stroke="#171a29" strokeWidth="1.5" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
        </g>
      </svg>
      {writing && <Writer key={writing.id} item={writing} page={page} size={size} scale={scale} onWrite={onWrite} onDone={() => onWrite(null)} />}
    </div>
  );
}

/** Typing happens in a real text field laid over the page, which brings the phone's keyboard and spell checking. */
function Writer({ item, page, size, scale, onWrite, onDone }: { item: TextItem; page: EditPage; size: Size; scale: number; onWrite: (item: TextItem) => void; onDone: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.setSelectionRange(field.current.value.length, field.current.value.length);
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
      className="absolute top-0 left-0 resize-none overflow-hidden border-0 bg-transparent p-0 outline-2 outline-offset-4 outline-[#1d4fc4] outline-dashed"
      style={{
        width: item.w * scale + 1, height: item.h * scale, color: item.color, caretColor: '#1d4fc4',
        font: `${item.bold ? 'bold ' : ''}${item.size * scale}px/${LINE_HEIGHT} ${FONT}`, transformOrigin: '0 0',
        transform: `translate(${x * scale}px, ${y * scale}px) rotate(${turned(item.angle, page.turn)}deg)`,
      }}
    />
  );
}
