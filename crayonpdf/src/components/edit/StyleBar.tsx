import type { Item } from '../../lib/edit';
import { Checkbox, cx, Slider } from '../ui';
import { COLORS, HIGHLIGHTS, type Mode, type Style } from './style';

/** Settings for the selected item, or for the next one. */
export function StyleBar({ mode, item, style, onStyle }: { mode: Mode; item: Item | null; style: Style; onStyle: (change: Partial<Style>, tag: string) => void }) {
  const kind = item?.kind ?? (mode === 'arrow' ? 'line' : mode === 'select' ? null : mode);
  if (!kind || kind === 'image') return null;
  const shape = kind === 'box' || kind === 'oval';
  const color = item && 'color' in item ? item.color : kind === 'highlight' ? style.highlight : style.color;
  const fill = item && 'fill' in item ? item.fill : style.fill;
  return (
    <div data-writing className="grid items-start gap-x-6 gap-y-3 sm:grid-cols-[auto_minmax(0,1fr)]" data-testid="style-bar">
      {kind === 'highlight'
        ? <Swatches value={color} options={HIGHLIGHTS} onChange={(highlight) => onStyle({ highlight }, 'color')} />
        : <Swatches value={color} options={COLORS} onChange={(c) => onStyle({ color: c }, 'color')} />}
      {kind === 'text' && <Slider label="Text size" min={8} max={72} value={item?.kind === 'text' ? item.size : style.size} format={(v) => `${v} pt`} onChange={(size) => onStyle({ size }, 'size')} />}
      {(kind === 'ink' || kind === 'line' || (shape && !fill)) && (
        <Slider label="Thickness" min={1} max={20} value={Math.round(item && 'width' in item ? item.width : style.width)} format={(v) => `${v} pt`} onChange={(width) => onStyle({ width }, 'width')} />
      )}
      {shape && (
        <div className="sm:col-span-2">
          <Checkbox label="Filled" hint={fill ? 'This covers what’s underneath but doesn’t erase it. The text below stays in the file, where others can find it.' : undefined} checked={fill} onChange={(f) => onStyle({ fill: f }, 'fill')} />
        </div>
      )}
    </div>
  );
}

function Swatches({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium">Colour</legend>
      <div className="flex flex-wrap gap-0.5">
        {options.map((o) => (
          <label key={o.value} title={o.label} className={cx('grid size-11 place-items-center rounded-xl border-2 has-focus-visible:outline-3 has-focus-visible:outline-(--focus)', o.value === value ? 'border-primary' : 'border-transparent')}>
            <input type="radio" name="edit-color" className="sr-only" checked={o.value === value} onChange={() => onChange(o.value)} />
            <span className="size-7 rounded-full border border-control" style={{ background: o.value }} />
            <span className="sr-only">{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
