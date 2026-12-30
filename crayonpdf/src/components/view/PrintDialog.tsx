import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Size } from '../../lib/edit';
import { inApp, printInApp } from '../../lib/android';
import { toAppError, type AppError } from '../../lib/errors';
import { saveBlob } from '../../lib/files';
import { baseName, plural } from '../../lib/format';
import type { Thumbnailer } from '../../lib/thumbs';
import { Modal } from '../Modal';
import { PageThumb } from '../PageThumb';
import { Button, Checkbox, Choices, cx, ProblemBox, TextField } from '../ui';
import { choosePages, describePages, planSheets, type Orientation, type PerSheet, type Which } from './printPlan';

const DPI = 200;
/** Drawing more at once can exhaust a phone's memory. */
const MOST = 200;
const MARGIN = 12;
/** Between pages that share a sheet. Millimetres, like the margin. */
const GAP = 5;
const PAPERS = { '': 'Automatic', A4: 'A4', A3: 'A3', A5: 'A5', letter: 'Letter', legal: 'Legal' };

/**
 * Pages are drawn first and printed as pictures. Browsers on phones can't print a PDF from inside a page,
 * and this way every browser prints the same thing.
 */
export function PrintDialog({ doc, name, sizes, page, thumbs, onClose }: { doc: string; name: string; sizes: Size[]; page: number; thumbs: Thumbnailer; onClose: () => void }) {
  const [toFile, setToFile] = useState(false);
  const [which, setWhich] = useState<Which>('all');
  const [range, setRange] = useState('');
  const [grey, setGrey] = useState(false);
  const [orientation, setOrientation] = useState<Orientation>('auto');
  const [perSheet, setPerSheet] = useState<PerSheet>(1);
  const [paper, setPaper] = useState<keyof typeof PAPERS>('');
  const [scale, setScale] = useState<'fit' | 'margin' | 'actual'>('fit');
  const [reverse, setReverse] = useState(false);
  const [done, setDone] = useState<{ count: number; of: number } | null>(null);
  const [problem, setProblem] = useState<AppError | null>(null);
  const live = useRef(true);
  const paperId = useId();
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      thumbs.forget(doc);
    };
  }, [thumbs, doc]);

  const { pages, rangeProblem } = useMemo(() => {
    try {
      return { pages: choosePages(which, sizes.length, page, range), rangeProblem: null };
    } catch (error) {
      return { pages: [], rangeProblem: toAppError(error).message };
    }
  }, [which, sizes, page, range]);
  const plan = useMemo(() => planSheets(pages, sizes, perSheet, orientation, reverse), [pages, sizes, perSheet, orientation, reverse]);
  const tooMany = pages.length > MOST;
  const summary = done ? `Getting page ${done.count + 1} of ${done.of} ready`
    : tooMany ? `Up to ${MOST} pages can be printed at a time. Choose fewer, like 1-${MOST}.`
    : pages.length ? `${plural(pages.length, 'page')} on ${plural(plan.sheets.length, 'sheet')}` : 'No pages chosen yet.';

  /** One page as a picture, in the chosen colours. */
  const draw = async (index: number, greys: string[]) => {
    const { width, height } = sizes[index]!;
    const longSide = Math.min(4000, Math.round(((Math.max(width, height) / 72) * DPI) / Math.sqrt(perSheet)));
    const image = await load(await thumbs.page(doc, index, longSide));
    if (!grey) return image;
    const url = await greyCopy(image);
    greys.push(url);
    return load(url);
  };
  const actual = scale === 'actual' && perSheet === 1;
  const margin = scale === 'margin' ? MARGIN : 0;

  const makePdf = async (useFile: (file: Blob) => unknown) => {
    setProblem(null);
    const greys: string[] = [];
    let count = 0;
    try {
      const { sheetsToPdf } = await import('./printPdf');
      const file = await sheetsToPdf({
        plan, sizes, paper, auto: orientation === 'auto', margin, gap: GAP, actual,
        picture: async (index) => {
          if (!live.current) throw new Error('Closed');
          setDone({ count: count++, of: pages.length });
          const image = await draw(index, greys);
          return new Uint8Array(await (await fetch(image.src)).arrayBuffer());
        },
      });
      if (!live.current) return;
      await useFile(file);
      onClose();
    } catch (error) {
      if (live.current) setProblem(toAppError(error));
    } finally {
      greys.forEach((url) => URL.revokeObjectURL(url));
      if (live.current) setDone(null);
    }
  };

  const saveFile = () => makePdf((file) => saveBlob(file, `${baseName(name)}-print.pdf`));

  const print = async () => {
    // Android's own print screen takes a PDF.
    if (inApp) return makePdf((file) => printInApp(file, `${baseName(name)}.pdf`, paper, plan.landscape));
    setProblem(null);
    const sheets = document.createElement('div');
    sheets.className = 'print-sheets';
    sheets.style.setProperty('--gap', `${GAP}mm`);
    sheets.style.setProperty('--margin', `${margin}mm`);
    const style = document.createElement('style');
    style.textContent = `@page { size: ${paper} ${plan.landscape ? 'landscape' : 'portrait'}; }`;
    const greys: string[] = [];
    try {
      let count = 0;
      for (const cells of plan.sheets) {
        const sheet = document.createElement('div');
        sheet.style.gridTemplate = `repeat(${plan.rows}, minmax(0, 1fr)) / repeat(${plan.columns}, minmax(0, 1fr))`;
        if (perSheet > 1) sheet.className = 'several';
        for (const { index, turned } of cells) {
          setDone({ count: count++, of: pages.length });
          const { width, height } = sizes[index]!;
          const image = await draw(index, greys);
          if (!live.current) return;
          image.alt = `Page ${index + 1}`;
          if (turned) image.className = 'turned';
          if (actual) {
            image.classList.add('actual');
            image.style.width = `${width}pt`;
            image.style.height = `${height}pt`;
          }
          const cell = document.createElement('div');
          cell.append(image);
          sheet.append(cell);
        }
        sheets.append(sheet);
      }
      document.head.append(style);
      document.body.append(sheets);
      // Some browsers return from print() at once, others when the print window closes. This event follows in both.
      const closed = new Promise((resolve) => window.addEventListener('afterprint', resolve, { once: true }));
      window.print();
      await closed;
      if (live.current) onClose();
    } catch (error) {
      if (live.current) setProblem(toAppError(error));
    } finally {
      sheets.remove();
      style.remove();
      greys.forEach((url) => URL.revokeObjectURL(url));
      if (live.current) setDone(null);
    }
  };

  return (
    <Modal title="Print" onClose={onClose}>
      <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (pages.length && !tooMany && !done) void (toFile ? saveFile() : print()); }}>
        <Choices legend="Print to" value={toFile ? 'file' : 'printer'} onChange={(v) => setToFile(v === 'file')} options={[{ value: 'printer', label: 'Printer' }, { value: 'file', label: 'PDF file' }]} />
        <Choices legend="Pages" value={which} onChange={setWhich} compact options={[
          { value: 'all', label: 'All' }, { value: 'this', label: 'This' }, { value: 'odd', label: 'Odd' }, { value: 'even', label: 'Even' }, { value: 'some', label: 'Pick' },
        ]} />
        {which === 'some' && (
          <div className="grid gap-2">
            <TextField label="Which pages" value={range} onChange={(e) => setRange(e.target.value)} error={rangeProblem} autoComplete="off" hint="Tap pages below, or type them, like 1-3, 5" />
            <PagePicker doc={doc} count={sizes.length} thumbs={thumbs} chosen={pages} onChange={(next) => setRange(describePages(next))} />
          </div>
        )}
        <Choices legend="Colour" value={grey ? 'grey' : 'colour'} onChange={(v) => setGrey(v === 'grey')} options={[{ value: 'colour', label: 'Colour' }, { value: 'grey', label: 'Black & white' }]} />
        <Choices legend="Orientation" value={orientation} onChange={setOrientation} compact options={[{ value: 'auto', label: 'Auto' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }]} />
        <details className="rounded-2xl border border-line">
          <summary className="min-h-11 rounded-2xl px-4 py-2.5 font-medium">More options</summary>
          <div className="grid gap-5 px-4 pt-2 pb-4">
            <Choices legend="Pages on each sheet" value={perSheet} onChange={setPerSheet} compact options={([1, 2, 4, 6, 9] as const).map((n) => ({ value: n, label: `${n}` }))} />
            <Choices legend="Size" value={perSheet > 1 && scale === 'actual' ? 'fit' : scale} onChange={setScale} compact options={[
              { value: 'fit', label: 'Fill sheet' }, { value: 'margin', label: 'With margin' }, ...(perSheet === 1 ? [{ value: 'actual' as const, label: 'Actual size' }] : []),
            ]} />
            <div>
              <label htmlFor={paperId} className="mb-1.5 block font-medium">Paper</label>
              <select id={paperId} value={paper} onChange={(e) => setPaper(e.target.value as keyof typeof PAPERS)} className="min-h-12 w-full rounded-xl border border-control bg-solid px-3 text-base text-ink">
                {Object.entries(PAPERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <Checkbox label="Last page first" hint="For printers that stack sheets face up" checked={reverse} onChange={setReverse} />
          </div>
        </details>
        {problem && <ProblemBox message={problem.message} hint={problem.hint} />}
        <div>
          <p role="status" className="mb-2 font-medium">{summary}</p>
          <Button type="submit" variant="primary" className="w-full" disabled={!pages.length || tooMany || !!done}>{done ? 'Getting ready…' : toFile ? 'Save PDF' : 'Print'}</Button>
          <p className="mt-2 text-sm text-muted">{toFile ? 'Pages are saved as pictures, so their text can’t be searched. To keep the file as it is, use Save instead.' : 'Next, pick your printer. Its window also has copies and two-sided printing, and finds Wi-Fi printers near you.'}</p>
        </div>
      </form>
    </Modal>
  );
}

function PagePicker({ doc, count, thumbs, chosen, onChange }: { doc: string; count: number; thumbs: Thumbnailer; chosen: number[]; onChange: (pages: number[]) => void }) {
  const on = new Set(chosen);
  return (
    <fieldset>
      <legend className="sr-only">Tap to choose pages</legend>
      <div className="mb-2 flex gap-2">
        <Button className="min-h-11 flex-1" onClick={() => onChange(Array.from({ length: count }, (_, i) => i))}>Select all</Button>
        <Button className="min-h-11 flex-1" onClick={() => onChange([])}>Clear</Button>
      </div>
      <ul className="grid max-h-72 grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-2 overflow-y-auto p-1">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>
            <label className={cx('grid justify-items-center gap-1 rounded-xl border-2 p-1.5 text-sm has-focus-visible:outline-3 has-focus-visible:outline-(--focus)', on.has(i) ? 'border-primary bg-tile font-semibold' : 'border-line')}>
              <PageThumb thumbs={thumbs} doc={doc} index={i} className="h-20 w-full" />
              <span className="flex items-center gap-1.5">
                <input type="checkbox" aria-label={`Page ${i + 1}`} className="size-4 accent-(--primary)" checked={on.has(i)} onChange={() => onChange(on.has(i) ? chosen.filter((p) => p !== i) : [...chosen, i])} />
                {i + 1}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

async function load(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Made grey here rather than by a CSS filter, which some browsers skip or blur when printing. */
async function greyCopy(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const pen = canvas.getContext('2d')!;
  pen.drawImage(image, 0, 0);
  pen.globalCompositeOperation = 'saturation'; // takes the colour of what's painted: none
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('The page could not be made grey');
  return URL.createObjectURL(blob);
}
