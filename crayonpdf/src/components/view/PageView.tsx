import { memo, useEffect, useRef, useState } from 'react';
import type { HitPart } from '../../lib/pdfSearch';
import type { PageText, TextPiece } from '../../lib/processors/pageText';
import type { Thumbnailer } from '../../lib/thumbs';

interface PageViewProps {
  doc: string;
  index: number;
  thumbs: Thumbnailer;
  text: (index: number) => Promise<PageText>;
  box: { left: number; top: number; width: number; height: number };
  hits: { parts: HitPart[]; current: boolean }[] | undefined;
  onPage: (index: number) => void;
}

/** One page: its picture, invisible text on top to select and search, and its links. */
export const PageView = memo(function PageView({ doc, index, thumbs, text, box, hits, onPage }: PageViewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const [content, setContent] = useState<PageText | null>(null);
  const drawn = useRef(false);

  useEffect(() => {
    let live = true;
    // Pages that only fly past are never drawn, and zooming draws once it settles. Until then the old picture stretches.
    const timer = setTimeout(() => {
      thumbs.bitmap(doc, index, Math.round(box.width * Math.min(devicePixelRatio, 3))).then(
        (bitmap) => {
          const target = canvas.current;
          if (!live || !target) return bitmap.close();
          target.width = bitmap.width;
          target.height = bitmap.height;
          target.getContext('bitmaprenderer')?.transferFromImageBitmap(bitmap);
          target.dataset.drawn = 'yes';
          drawn.current = true;
          setFailed(false);
        },
        () => live && !drawn.current && setFailed(true),
      );
    }, drawn.current ? 200 : 60);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [thumbs, doc, index, box.width]);

  useEffect(() => {
    let live = true;
    text(index).then((found) => live && setContent(found), () => {}); // Without text the picture still reads fine.
    return () => {
      live = false;
    };
  }, [text, index]);

  return (
    <section aria-label={`Page ${index + 1}`} data-testid="view-page" className="absolute overflow-hidden rounded-[3px] bg-white text-black shadow-[0_2px_14px_var(--shade)]" style={{ ...box, containerType: 'inline-size' }}>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />
      {failed && <p className="absolute inset-x-4 top-1/3 text-center">Page {index + 1} couldn’t be drawn. The rest of the file still works.</p>}
      {content && <Words pieces={content.pieces} hits={hits} />}
      {content?.links.map((link, i) => {
        const place = { left: `${link.x * 100}%`, top: `${link.y * 100}%`, width: `${link.width * 100}%`, height: `${link.height * 100}%` };
        const { to } = link;
        return typeof to === 'number'
          ? <button key={i} data-pdf-link="" type="button" aria-label={`Go to page ${to + 1}`} className="absolute hover:bg-[#1d4fc4]/10" style={place} onClick={() => onPage(to)} />
          : <a key={i} data-pdf-link="" href={to} title={to} aria-label={`Open ${to}`} target="_blank" rel="noopener noreferrer" className="absolute hover:bg-[#1d4fc4]/10" style={place} />;
      })}
    </section>
  );
}, (a, b) => a.doc === b.doc && a.index === b.index && a.hits === b.hits && a.text === b.text && a.onPage === b.onPage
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
