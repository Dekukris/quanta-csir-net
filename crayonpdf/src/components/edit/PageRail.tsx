import { Reorder, useDragControls } from 'framer-motion';
import { memo, useEffect, useRef } from 'react';
import type { EditPage } from '../../lib/edit';
import type { Thumbnailer } from '../../lib/thumbs';
import { PageThumb } from '../PageThumb';
import { cx, Glyph } from '../ui';

interface Props {
  pages: EditPage[];
  current: string;
  thumbs: Thumbnailer;
  doc: string;
  onSelect: (id: string) => void;
  onReorder: (ids: string[]) => void;
  onDropped: () => void;
}
/** Everything the strip shows. Drawing on a page doesn't change it, so long files aren't laid out again each time. */
const looks = (pages: EditPage[]) => pages.map((p) => `${p.id} ${p.turn}`).join();

export const PageRail = memo(function PageRail({ pages, current, thumbs, doc, onSelect, onReorder, onDropped }: Props) {
  return (
    <Reorder.Group as="ul" axis="x" aria-label="Pages" values={pages.map((p) => p.id)} onReorder={onReorder} layoutScroll className="flex gap-2 overflow-x-auto p-1.5">
      {pages.map((page, i) => (
        <Tile key={page.id} page={page} number={i + 1} active={page.id === current} thumbs={thumbs} doc={doc} onSelect={onSelect} onDropped={onDropped} />
      ))}
    </Reorder.Group>
  );
}, (a, b) => a.current === b.current && a.onSelect === b.onSelect && a.onReorder === b.onReorder && looks(a.pages) === looks(b.pages));

function Tile({ page, number, active, thumbs, doc, onSelect, onDropped }: { page: EditPage; number: number; active: boolean } & Pick<Props, 'thumbs' | 'doc' | 'onSelect' | 'onDropped'>) {
  const controls = useDragControls();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Scrolls the strip alone. scrollIntoView would move the whole page too.
    const strip = button.current?.closest('ul');
    if (!active || !strip) return;
    const [tile, view] = [button.current!.getBoundingClientRect(), strip.getBoundingClientRect()];
    if (tile.left < view.left) strip.scrollLeft += tile.left - view.left - 12;
    if (tile.right > view.right) strip.scrollLeft += tile.right - view.right + 12;
  }, [active, number]);
  return (
    <Reorder.Item value={page.id} tabIndex={-1} dragListener={false} dragControls={controls} onDragEnd={onDropped} whileDrag={{ zIndex: 10 }}
      className={cx('relative grid shrink-0 justify-items-center rounded-2xl border bg-solid', active ? 'border-primary ring-2 ring-(--primary)' : 'border-line')} data-testid="page-tile">
      <button ref={button} type="button" aria-label={`Page ${number}`} aria-current={active ? 'page' : undefined} onClick={() => onSelect(page.id)} className="grid justify-items-center gap-1 rounded-2xl p-2 pb-0 text-sm">
        <span className="transition-transform" style={{ rotate: `${page.turn}deg` }}><PageThumb thumbs={thumbs} doc={doc} index={page.src} className="size-20" /></span>
        <span>{number}</span>
      </button>
      <span className="grid h-9 w-full cursor-grab touch-none place-items-center text-muted active:cursor-grabbing" onPointerDown={(e) => controls.start(e)} title="Drag to reorder" aria-hidden="true" data-testid="page-grip">
        <Glyph name="grip" className="size-5 rotate-90" />
      </span>
    </Reorder.Item>
  );
}
