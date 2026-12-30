import { memo, useEffect, useRef, useState } from 'react';
import type { HitPart } from '../../lib/pdfSearch';
import type { PageText, TextPiece } from '../../lib/processors/pageText';
import type { Part } from '../../lib/processors/pdfToImages';
import type { Thumbnailer } from '../../lib/thumbs';
import { unturn, type Turn } from './layout';

interface PageViewProps {
  doc: string;
  index: number;
  thumbs: Thumbnailer;
  text: (index: number) => Promise<PageText>;
  box: { left: number; top: number; width: number; height: number };
  turn: Turn;
  /** The page's width before any zoom or turning, in CSS pixels. */
  plain: number;
  zoom: number;
  /** What's on screen, once scrolling and zooming have settled. */
  seen: Part | null;
  hits: { parts: HitPart[]; current: boolean }[] | undefined;
  onPage: (index: number) => void;
}

const sharpness = () => Math.min(devicePixelRatio, 3);
/** Drawn beyond the edge of the screen, so that a small move shows nothing blurred. */
const MARGIN = 0.15;

/** The part of a page that's on screen and a little more, as shares of the unturned page. Null when none of it is. */
function partSeen(seen: Part, { left, top, width, height }: PageViewProps['box'], turn: Turn): Part | null {
  const [mx, my] = [seen.w * MARGIN, seen.h * MARGIN];
  const from = { x: Math.max(0, (seen.x - mx - left) / width), y: Math.max(0, (seen.y - my - top) / height) };
  const to = { x: Math.min(1, (seen.x + seen.w + mx - left) / width), y: Math.min(1, (seen.y + seen.h + my - top) / height) };
  return to.x > from.x && to.y > from.y ? unturn({ ...from, w: to.x - from.x, h: to.y - from.y }, turn) : null;
}

const put = (target: HTMLCanvasElement, bitmap: ImageBitmap) => {
  target.width = bitmap.width;
  target.height = bitmap.height;
  target.getContext('bitmaprenderer')?.transferFromImageBitmap(bitmap);
  target.dataset.drawn = 'yes';
};

/** One page: its picture, a sharper one of the part that's zoomed in on, invisible text on top to select and search, and its links. */
export const PageView = memo(function PageView({ doc, index, thumbs, text, box, turn, plain, zoom, seen, hits, onPage }: PageViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const detail = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const [content, setContent] = useState<PageText | null>(null);

  const pixels = Math.round(plain * sharpness());
  useEffect(() => {
    let live = true;
    // Pages that only fly past are never drawn.
    const timer = setTimeout(() => {
      thumbs.bitmap(doc, index, pixels, 'whole').then(
        (bitmap) => {
          if (!live || !canvas.current) return bitmap.close();
          put(canvas.current, bitmap);
          setFailed(false);
        },
        () => live && !canvas.current?.dataset.drawn && setFailed(true),
      );
    }, 40);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [thumbs, doc, index, pixels]);
  useEffect(() => () => thumbs.leave(doc, index), [thumbs, doc, index]);

  // Zoomed in, only what's on screen is drawn again. The whole page that large would take more memory than a phone has.
  useEffect(() => {
    const target = detail.current!;
    if (zoom <= 1.02) {
      target.width = target.height = 1;
      target.hidden = true;
      return;
    }
    const part = seen && partSeen(seen, box, turn);
    if (!part) return;
    let live = true;
    thumbs.bitmap(doc, index, pixels * zoom, 'part', part).then((bitmap) => {
      if (!live) return bitmap.close();
      put(target, bitmap);
      Object.assign(target.style, { left: `${part.x * 100}%`, top: `${part.y * 100}%`, width: `${part.w * 100}%`, height: `${part.h * 100}%` });
      target.hidden = false;
    }, () => {}); // the whole page is still there
    return () => {
      live = false;
    };
    // `box` only changes with the zoom or the screen, and `seen` follows both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbs, doc, index, pixels, zoom, seen, turn]);

  useEffect(() => {
    let live = true;
    text(index).then((found) => live && setContent(found), () => {}); // Without text the picture still reads fine.
    return () => {
      live = false;
    };
  }, [text, index]);

  const flat = turn % 180 === 0;
  return (
    <section aria-label={`Page ${index + 1}`} data-testid="view-page" className="absolute overflow-hidden bg-white text-black shadow-[0_1px_8px_var(--shade)]" style={box}>
      {/* The page as the file has it. Turning it for reading turns all of this. */}
      <div className="absolute top-1/2 left-1/2" style={{ width: flat ? box.width : box.height, height: flat ? box.height : box.width, transform: `translate(-50%, -50%) rotate(${turn}deg)`, containerType: 'inline-size' }}>
        <canvas ref={canvas} aria-hidden="true" className="page-picture absolute inset-0 size-full" />
        <canvas ref={detail} hidden aria-hidden="true" className="page-picture absolute" data-testid="detail" />
        {content && <Words pieces={content.pieces} hits={hits} />}
        {content?.links.map((link, i) => {
          const place = { left: `${link.x * 100}%`, top: `${link.y * 100}%`, width: `${link.width * 100}%`, height: `${link.height * 100}%` };
          const { to } = link;
          return typeof to === 'number'
            ? <button key={i} data-pdf-link="" type="button" aria-label={`Go to page ${to + 1}`} className="absolute hover:bg-[#1d4fc4]/10" style={place} onClick={() => onPage(to)} />
            : <a key={i} data-pdf-link="" href={to} title={to} aria-label={`Open ${to}`} target="_blank" rel="noopener noreferrer" className="absolute hover:bg-[#1d4fc4]/10" style={place} />;
        })}
      </div>
      {failed && <p className="absolute inset-x-4 top-1/3 text-center">Page {index + 1} couldn’t be drawn. The rest of the file still works.</p>}
    </section>
  );
}, (a, b) => a.doc === b.doc && a.index === b.index && a.hits === b.hits && a.text === b.text && a.onPage === b.onPage
  && a.turn === b.turn && a.plain === b.plain && a.zoom === b.zoom && a.seen === b.seen
  && a.box.left === b.box.left && a.box.top === b.box.top && a.box.width === b.box.width && a.box.height === b.box.height);

let pen: CanvasRenderingContext2D | null = null;
/** How wide our stand-in font sets this text, per unit of size. */
function naturalWidth(text: string) {
  pen ??= document.createElement('canvas').getContext('2d')!;
  pen.font = '100px sans-serif';
  return pen.measureText(text).width / 100;
}

const Words = memo(function Words({ pieces, hits }: { pieces: TextPiece[]; hits: PageViewProps['hits'] }) {
  const marks = new Map<number, (HitPart & { current: boolean })[]>();
  for (const { parts, current } of hits ?? []) for (const part of parts) marks.set(part.piece, [...(marks.get(part.piece) ?? []), { ...part, current }]);
  return (
    <div className="view-words" data-testid="view-words">
      {pieces.map((piece, i) => {
        const stretch = piece.width / (naturalWidth(piece.text) * piece.size);
        return (
          <span key={i}>
            {piece.text && (
              <span style={{ left: `${piece.x * 100}%`, top: `${piece.y * 100}%`, fontSize: `${piece.size * 100}cqw`, transform: `rotate(${piece.angle}rad) scaleX(${Number.isFinite(stretch) ? stretch : 1})` }}>
                {marked(piece.text, marks.get(i))}
              </span>
            )}
            {piece.ends && <br />}
          </span>
        );
      })}
    </div>
  );
});

function marked(text: string, marks: (HitPart & { current: boolean })[] | undefined) {
  if (!marks) return text;
  const out = [];
  let at = 0;
  for (const { start, end, current } of marks) {
    out.push(text.slice(at, start), <mark key={start} data-current={current || undefined}>{text.slice(start, end)}</mark>);
    at = end;
  }
  out.push(text.slice(at));
  return out;
}
