import type { Item } from '../../lib/edit';
import { Checkbox, cx } from '../ui';
import { COLORS, HIGHLIGHTS, type Mode, type Style } from './style';

type Kind = Item['kind'];
/** What the tool in hand will make. */
const KINDS: Partial<Record<Mode, Kind>> = { arrow: 'line', date: 'text', cover: 'box', dot: 'oval' };

/** Settings for the selected item, or for the next one. */
export function StyleBar({ mode, item, style, onStyle }: { mode: Mode; item: Item | null; style: Style; onStyle: (change: Partial<Style>, tag: string) => void }) {
  const kind = item?.kind ?? (mode === 'select' || mode === 'retype' || mode === 'erase' ? null : (KINDS[mode] ?? (mode as Kind)));
  if (!kind || kind === 'image') return null;
  const covering = !item && mode === 'cover';
  const shape = (kind === 'box' || kind === 'oval') && !(mode === 'dot' && !item) && !covering;
  const color = item && 'color' in item ? item.color : kind === 'highlight' ? style.highlight : style.color;
  const fill = item && 'fill' in item ? item.fill : style.fill;
  const bold = item?.kind === 'text' ? !!item.bold : style.bold;
  const thick = kind !== 'text' && kind !== 'highlight' && !covering && !(mode === 'dot' && !item) && !(shape && fill);
  return (
    <div data-writing className="flex flex-wrap items-center gap-x-4 gap-y-1 lg:min-w-1/2" data-testid="style-bar">
      {!covering && (kind === 'highlight'
        ? <Swatches value={color} options={HIGHLIGHTS} onChange={(highlight) => onStyle({ highlight }, 'color')} />
        : <Swatches value={color} options={COLORS} onChange={(c) => onStyle({ color: c }, 'color')} />)}
      {kind === 'text' && (
        <>
          <button type="button" aria-pressed={bold} className={cx('min-h-11 min-w-11 rounded-xl border px-3 font-bold', bold ? 'border-primary bg-primary text-on-primary' : 'border-line bg-tile hover:bg-tile-hover')} onClick={() => onStyle({ bold: !bold }, 'bold')}>Bold</button>
          <Range label="Text size" min={8} max={72} value={Math.round(item?.kind === 'text' ? item.size : style.size)} onChange={(size) => onStyle({ size }, 'size')} />
        </>
      )}
      {thick && <Range label="Thickness" min={1} max={20} value={Math.round(item && 'width' in item ? item.width : style.width)} onChange={(width) => onStyle({ width }, 'width')} />}
      {shape && <Checkbox label="Filled" checked={fill} onChange={(f) => onStyle({ fill: f }, 'fill')} />}
      {(covering || (shape && fill)) && <p className="basis-full text-sm text-muted">This covers what’s underneath but doesn’t erase it. The text below stays in the file, where others can find it.</p>}
    </div>
  );
}

function Range({ label, value, ...rest }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <label className="flex min-w-40 flex-1 items-center gap-2 sm:max-w-72">
      <span className="shrink-0 text-sm">{label}</span>
      <input type="range" {...rest} value={value} aria-label={label} aria-valuetext={`${value} points`} className="min-w-0 flex-1" onChange={(e) => rest.onChange(Number(e.target.value))} />
      <span className="w-6 text-right text-sm font-semibold tabular-nums" aria-hidden="true">{value}</span>
    </label>
  );
}

function Swatches({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">Colour</legend>
      <div className="flex">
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
