import { Reorder, useDragControls } from 'framer-motion';
import { useState, type ReactNode } from 'react';
import { Glyph, IconButton } from './ui';

interface Row {
  id: string;
  file: File;
}

/** Reorder by dragging the handle, or with the up and down buttons (keyboard and switch users, tiny screens). */
export function SortableList<T extends Row>({ items, onChange, renderDetails, renderBelow, preview }: {
  items: T[];
  onChange: (items: T[]) => void;
  renderDetails: (item: T) => ReactNode;
  renderBelow?: (item: T) => ReactNode;
  preview?: (item: T) => ReactNode;
}) {
  const [announcement, setAnnouncement] = useState('');
  const move = (index: number, by: number) => {
    const to = index + by;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(to, 0, moved!);
    onChange(next);
    setAnnouncement(`${moved!.file.name} is now number ${to + 1} of ${next.length}`);
  };
  // Rows are tracked by id, because an item is replaced when its file finishes opening.
  const reorder = (ids: string[]) => onChange(ids.map((id) => items.find((i) => i.id === id)!));
  const remove = (item: T) => {
    onChange(items.filter((i) => i.id !== item.id));
    setAnnouncement(`${item.file.name} removed`);
  };
  return (
    <>
      <Reorder.Group axis="y" values={items.map((i) => i.id)} onReorder={reorder} className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {items.map((item, i) => (
          <SortableRow key={item.id} id={item.id}>
            {(handle) => (
              <>
                <div className="flex items-center gap-1 sm:gap-2">
                  {handle}
                  {preview?.(item)}
                  <div className="min-w-0 flex-1 px-1">
                    <p className="truncate font-medium" title={item.file.name}>{item.file.name}</p>
                    <div className="text-sm text-muted">{renderDetails(item)}</div>
                  </div>
                  <div className="flex max-sm:flex-col">
                    <IconButton label={`Move ${item.file.name} up`} aria-disabled={i === 0} onClick={() => move(i, -1)}><Glyph name="up" /></IconButton>
                    <IconButton label={`Move ${item.file.name} down`} aria-disabled={i === items.length - 1} onClick={() => move(i, 1)}><Glyph name="down" /></IconButton>
                  </div>
                  <IconButton label={`Remove ${item.file.name}`} onClick={() => remove(item)}><Glyph name="close" /></IconButton>
                </div>
                {renderBelow?.(item)}
              </>
            )}
          </SortableRow>
        ))}
      </Reorder.Group>
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </>
  );
}

function SortableRow({ id, children }: { id: string; children: (handle: ReactNode) => ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={id}
      tabIndex={-1} // the up and down buttons are the keyboard route
      dragListener={false}
      dragControls={controls}
      whileDrag={{ scale: 1.02, zIndex: 10 }}
      className="relative rounded-[20px] border border-line bg-solid p-2 shadow-sm"
      data-testid="file-row"
    >
      {children(
        <span
          className="grid size-11 shrink-0 cursor-grab touch-none place-items-center text-muted active:cursor-grabbing"
          onPointerDown={(e) => controls.start(e)}
          data-testid="drag-handle"
          title="Drag to reorder"
          aria-hidden="true"
        >
          <Glyph name="grip" />
        </span>,
      )}
    </Reorder.Item>
  );
}
