import { useEffect, useRef, useState } from 'react';
import { toAppError, type AppError } from '../../lib/errors';
import type { Size } from '../../lib/edit';
import { parseRanges, rangeToIndices } from '../../lib/pageRange';
import type { Thumbnailer } from '../../lib/thumbs';
import { Modal } from '../Modal';
import { Button, Choices, ProblemBox, TextField } from '../ui';

const DPI = 200;
/** Drawing more at once can exhaust a phone's memory. */
const MOST = 200;

/**
 * Pages are drawn first and printed as pictures. Browsers on phones can't print a PDF from inside a page,
 * and this way every browser prints the same thing.
 */
export function PrintDialog({ doc, sizes, page, thumbs, onClose }: { doc: string; sizes: Size[]; page: number; thumbs: Thumbnailer; onClose: () => void }) {
  const [which, setWhich] = useState<'all' | 'this' | 'some'>(sizes.length > MOST ? 'this' : 'all');
  const [range, setRange] = useState('');
  const [done, setDone] = useState<{ count: number; of: number } | null>(null);
  const [problem, setProblem] = useState<AppError | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      thumbs.forget(doc);
    };
  }, [thumbs, doc]);

  let pages: number[] = [];
  let rangeProblem: string | null = null;
  try {
    pages = which === 'all' ? sizes.map((_, i) => i) : which === 'this' ? [page] : range.trim() ? parseRanges(range, sizes.length).flatMap(rangeToIndices) : [];
  } catch (error) {
    rangeProblem = toAppError(error).message;
  }
  const tooMany = pages.length > MOST ? `Up to ${MOST} pages can be printed at a time. Print it in parts, like 1-${MOST}.` : null;

  const print = async () => {
    setProblem(null);
    const sheets = document.createElement('div');
    sheets.className = 'print-sheets';
    // The first page decides which way the paper lies. Browsers can't mix the two reliably, so others are turned to fit.
    const isWide = (index: number) => sizes[index]!.width > sizes[index]!.height;
    const wide = isWide(pages[0]!);
    const paper = document.createElement('style');
    paper.textContent = `@page { size: ${wide ? 'landscape' : 'portrait'}; }`;
    try {
      for (const [count, index] of pages.entries()) {
        setDone({ count, of: pages.length });
        const { width, height } = sizes[index]!;
        const image = new Image();
        image.src = await thumbs.page(doc, index, Math.min(4000, Math.round((Math.max(width, height) / 72) * DPI)));
        await image.decode();
        if (!live.current) return;
        image.alt = `Page ${index + 1}`;
        const sheet = document.createElement('div');
        if (isWide(index) !== wide) sheet.className = 'turned';
        sheet.append(image);
        sheets.append(sheet);
      }
      document.head.append(paper);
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
      paper.remove();
      if (live.current) setDone(null);
    }
  };

  return (
    <Modal title="Print" onClose={onClose}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (pages.length && !tooMany && !done) void print(); }}>
        <Choices legend="Pages" value={which} onChange={setWhich} compact options={[{ value: 'all', label: `All ${sizes.length}` }, { value: 'this', label: `Page ${page + 1}` }, { value: 'some', label: 'Choose' }]} />
        {which === 'some' && <TextField label="Which pages" value={range} onChange={(e) => setRange(e.target.value)} error={rangeProblem} hint="For example 1-3, 5" />}
        {tooMany && <p role="status">{tooMany}</p>}
        {problem && <ProblemBox message={problem.message} hint={problem.hint} />}
        <Button type="submit" variant="primary" disabled={!pages.length || !!tooMany || !!done}>{done ? 'Getting ready…' : 'Print'}</Button>
        <p role="status" className="min-h-6 text-sm text-muted">{done ? `Page ${done.count + 1} of ${done.of}` : ''}</p>
      </form>
    </Modal>
  );
}
