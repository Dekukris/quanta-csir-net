import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/** Tells the CSS where the pointer is, so the liquid drop starts under it. */
function trackPointer(e: PointerEvent<HTMLElement>) {
  const box = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - box.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - box.top}px`);
}

const VARIANTS = {
  primary: 'bg-primary text-on-primary font-semibold [--drop:var(--primary-hover)] shadow-[inset_0_1px_0_rgb(255_255_255/0.35)]',
  glass: 'bg-tile text-ink font-medium border border-line [--drop:var(--tile-hover)] shadow-[inset_0_1px_0_var(--edge)]',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}
export function Button({ variant = 'glass', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      onPointerEnter={trackPointer}
      className={cx(
        'liquid inline-flex min-h-12 items-center justify-center gap-2 rounded-[18px] px-5 py-2 text-base disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    />
  );
}

export function IconButton({ label, children, className, ...rest }: ButtonProps & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-tile-hover hover:text-ink aria-disabled:cursor-not-allowed aria-disabled:opacity-35',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

const GLYPHS = {
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 5l-7 7 7 7',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  plus: 'M12 5v14M5 12h14',
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  undo: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3',
  redo: 'm16 5 4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h3',
  turn: 'M19 5v5h-5M19 10a7.5 7.5 0 1 0 .5 5',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
  forward: 'm9 5 7 7-7 7',
  minus: 'M5 12h14',
  select: 'M6 3.500 18.500 11l-5.500 1.500L10 18z',
  text: 'M5 7V5h14v2M12 5v14M9 19h6',
  highlight: 'M4 20h16M8 16l-1-4 8-8 4 4-8 8z',
  ink: 'M3 17c3-8 6-11 7-9s-4 8-1 8 4-6 6-5-1 5 1 5 3-1 5-3',
  box: 'M4 6h16v12H4z',
  oval: 'M21 12c0 3.600-4 6.500-9 6.500S3 15.600 3 12s4-6.500 9-6.500 9 2.900 9 6.500Z',
  line: 'M5 19 19 5',
  arrow: 'M5 19 19 5M10 5h9v9',
  sign: 'M4 20h16M5 15c4-1 8-9 7-11s-4 4-3 8 3 3 5 0c0 2 1 3 2 2l1-1 2 1',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  retype: 'M4 7V5h11v2M9.500 5v10M7 15h4M13 20l.7-3 5.300-5.300 2.300 2.300L16 19.300z',
  pencil: 'M4 20l1-4.500L16 4.500l3.5 3.500L8.500 19zM13.500 7l3.500 3.500',
  save: 'M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14',
  share: 'M12 15V4M8 7.500 12 3.500l4 4M7 11H5v9h14v-9h-2',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  strike: 'M4 12h16M16.500 7c-.8-1.800-2.400-3-4.500-3-2.600 0-4.500 1.500-4.500 3.700 0 1 .4 1.800 1.200 2.400M7.500 16.500c.8 2.200 2.500 3.500 4.700 3.500 2.700 0 4.600-1.500 4.600-3.800 0-.7-.2-1.300-.5-1.800',
  erase: 'M8 19h12M5.500 13.500 13 6l6 6-7 7H8.500l-3-3a1.800 1.800 0 0 1 0-2.500ZM9.500 9.500l6 6',
  tick: 'm5 13 4.500 5L19 6',
  cross: 'M6 6l12 12M18 6 6 18',
  dot: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM12.500 12h-1',
  date: 'M5 6h14v14H5zM5 10.500h14M9 3.500V7M15 3.500V7',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9h.01',
  cover: 'M4 8h16v8H4zM7 8l-2 8M12 8l-2 8M17 8l-2 8',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  pages: 'M8 4h11v13H8zM5 8v12h11',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  tools: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 17h6M17 14v6',
  look: 'M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6ZM14.500 12a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0Z',
  landscape: 'M3 7h18v10H3zM17.500 12h.01',
  search: 'M20 20l-4.5-4.5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',
};
export function Glyph({ name, className = 'size-5' }: { name: keyof typeof GLYPHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={name === 'grip' || name === 'more' ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={GLYPHS[name]} />
    </svg>
  );
}

interface Choice<T> {
  value: T;
  label: string;
}
/** A radio group that looks like a row of buttons. Native radios bring arrow-key support for free. */
export function Choices<T extends string | number>({ legend, options, value, onChange, stacked, compact, pairs }: {
  legend: string;
  options: Choice<T>[];
  /** null when the current settings match none of the options. */
  value: T | null;
  onChange: (value: T) => void;
  stacked?: boolean;
  /** Tighter padding, for four options in a narrow panel. */
  compact?: boolean;
  /** Two to a row. */
  pairs?: boolean;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{legend}</legend>
      <div className={cx('grid gap-1.5', pairs ? 'grid-cols-2' : !stacked && 'auto-cols-fr grid-flow-col')}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cx(
              'flex min-h-11 items-center rounded-xl border py-1.5 text-[0.95rem] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)',
              compact ? 'px-1' : 'px-3',
              stacked ? 'justify-start' : 'justify-center text-center',
              o.value === value ? 'border-primary bg-primary font-semibold text-on-primary' : 'border-line bg-tile hover:bg-tile-hover',
            )}
          >
            <input type="radio" name={legend} className="sr-only" checked={o.value === value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Slider({ label, value, onChange, min, max, format }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  format: (value: number) => string;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex min-h-6 justify-between font-medium">
        <label htmlFor={id}>{label}</label>
        <span aria-hidden="true">{format(value)}</span>
      </div>
      <input id={id} type="range" min={min} max={max} value={value} aria-valuetext={format(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function TextField({ label, hint, error, className, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string | null;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block min-h-6 font-medium">{label}</label>
      <input
        id={id}
        className={cx('min-h-12 w-full rounded-xl border bg-solid px-3.5 text-base text-ink', error ? 'border-danger' : 'border-control', className)}
        aria-invalid={!!error}
        aria-describedby={`${id}-hint`}
        {...rest}
      />
      <p id={`${id}-hint`} aria-live="polite" className={cx('mt-1.5 text-sm', error ? 'text-danger' : 'text-muted')}>{error || hint}</p>
    </div>
  );
}

export function Checkbox({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-start gap-3 py-2">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--primary)" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function ProblemBox({ message, hint, children }: { message: string; hint: string; children?: ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger bg-solid p-4">
      <p className="font-semibold text-danger">{message}</p>
      <p className="mt-1">{hint}</p>
      {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

/** True once the element has come near the screen. Keeps long documents from drawing every page at once. */
export function useSeen<E extends Element>() {
  const ref = useRef<E>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (seen || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), { rootMargin: '300px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}
