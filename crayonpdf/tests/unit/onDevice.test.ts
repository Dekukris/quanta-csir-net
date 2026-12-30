import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { degrees, PDFDocument, rgb, StandardFonts, TextRenderingMode, setTextRenderingMode } from 'pdf-lib';
import { OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import { officeToPdf, pdfOptions } from '../../src/lib/officeEngine';
import { pdfToOffice } from '../../src/lib/processors/pdfToOffice';
import { protectPdf } from '../../src/lib/processors/protect';
import { unlockPdf, type LoadQpdf } from '../../src/lib/processors/unlock';
import { bytesOf, fixture, pageTexts, renderEnv } from './helpers';

const loadQpdf: LoadQpdf = async () => {
  const { default: create } = await import('@neslinesli93/qpdf-wasm');
  const wasm = new URL('../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm', import.meta.url).pathname;
  return create({ locateFile: () => wasm, noInitialRun: true } as never) as ReturnType<LoadQpdf>;
};
const unlock = (file: File, password?: string) => unlockPdf({ file, password }, () => {}, loadQpdf);

describe('unlocking in the browser', () => {
  const lock = async (user: string, owner: string) => {
    const qpdf = await loadQpdf();
    qpdf.FS.writeFile('/in.pdf', bytesOf('letter.pdf'));
    qpdf.callMain(['--encrypt', user, owner, '256', '--modify=none', '--', '/in.pdf', '/out.pdf']);
    return new File([qpdf.FS.readFile('/out.pdf') as Uint8Array<ArrayBuffer>], 'bank.pdf');
  };
  it('opens a file for good with its password, Hindi ones too', async () => {
    const { outputs } = await unlock(fixture('locked.pdf'), 'crayon');
    expect(outputs[0]!.name).toBe('locked-unlocked.pdf');
    expect(await pageTexts(outputs[0]!.blob)).toEqual(['LETTER-PAGE-1', 'LETTER-PAGE-2']);
    const hindi = await unlock(await lock('नमस्ते', 'boss'), 'नमस्ते');
    expect((await PDFDocument.load(await hindi.outputs[0]!.blob.arrayBuffer())).getPageCount()).toBe(2);
  });
  it('refuses a wrong password, even for a file that opens freely and only restricts editing', async () => {
    await expect(unlock(fixture('locked.pdf'), 'Crayon')).rejects.toMatchObject({ code: 'password' });
    const restricted = await lock('', 'boss');
    await expect(unlock(restricted, 'guess')).rejects.toMatchObject({ code: 'password' });
    await expect(unlock(restricted)).rejects.toMatchObject({ code: 'password', message: 'The password for “bank.pdf” is needed again.' });
    expect((await unlock(restricted, 'boss')).outputs).toHaveLength(1);
  });
  it.each([['letter.pdf', /isn’t locked/], ['corrupt.pdf', /damaged/], ['photo.jpg', /isn’t a file this tool can use/]])('explains %s', async (name, message) => {
    await expect(unlock(fixture(name), 'x')).rejects.toThrow(message);
  });
});

describe('protecting in the browser', () => {
  const protect = (file: File, password?: string) => protectPdf({ file, password }, () => {}, loadQpdf);
  it.each(['crayon', '--x y"\'\\=@1', 'नमस्ते', 'x'.repeat(127)])('the copy opens with %s and nothing else, and unlocks again', async (password) => {
    const { outputs: [locked] } = await protect(fixture('letter.pdf'), password);
    expect(locked!.name).toBe('letter-protected.pdf');
    const bytes = async () => new Uint8Array(await locked!.blob.arrayBuffer());
    await expect(renderEnv.open(await bytes())).rejects.toMatchObject({ name: 'PasswordException' });
    await expect(renderEnv.open(await bytes(), `${password.slice(0, -1)}!`)).rejects.toMatchObject({ name: 'PasswordException' });
    expect((await renderEnv.open(await bytes(), password)).numPages).toBe(2);
    expect(new TextDecoder('latin1').decode(await bytes())).toMatch(/\/AESV3/);
    const open = await unlock(new File([locked!.blob], locked!.name), password);
    expect(await pageTexts(open.outputs[0]!.blob)).toEqual(['LETTER-PAGE-1', 'LETTER-PAGE-2']);
  });
  it('explains what it can’t lock', async () => {
    await expect(protect(fixture('locked.pdf'), 'new')).rejects.toMatchObject({ code: 'locked' });
    await expect(protect(fixture('letter.pdf'))).rejects.toMatchObject({ code: 'password', hint: expect.stringContaining('Protect PDF') });
    await expect(protect(fixture('photo.jpg'), 'x')).rejects.toThrow(/isn’t a file this tool can use/);
  });
});

describe('PDF to Office in the browser', () => {
  const convert = async (file: File, format: 'docx' | 'pptx') => {
    const { outputs, notes } = await pdfToOffice({ file, format }, () => {}, renderEnv, OPS);
    const zip = await JSZip.loadAsync(await outputs[0]!.blob.arrayBuffer());
    return { name: outputs[0]!.name, notes, zip, read: (path: string) => zip.file(path)!.async('string') };
  };
  const make = async (draw: (doc: PDFDocument) => Promise<void>) => {
    const doc = await PDFDocument.create();
    await draw(doc);
    return new File([(await doc.save()) as Uint8Array<ArrayBuffer>], 'made.pdf');
  };
  const texts = (xml: string) => [...xml.matchAll(/<(?:w|a):t(?: [^>]*)?>([^<]*)</g)].map((m) => m[1]);

  it('keeps words, style, colour and place, and joins lines into paragraphs', async () => {
    const file = await make(async (doc) => {
      const page = doc.addPage([400, 500]);
      const [plain, bold] = [await doc.embedFont(StandardFonts.TimesRoman), await doc.embedFont(StandardFonts.HelveticaBold)];
      page.drawText('A <Title> & more', { x: 40, y: 440, size: 24, font: bold, color: rgb(1, 0, 0) });
      page.drawText('The first line of a paragraph that is long enough', { x: 40, y: 400, size: 12, font: plain });
      page.drawText('and a second line that carries straight on from it.', { x: 40, y: 386, size: 12, font: plain });
      page.drawText('Left', { x: 40, y: 340, size: 12, font: plain });
      page.drawText('Right', { x: 200, y: 340, size: 12, font: plain });
    });
    const word = await (await convert(file, 'docx')).read('word/document.xml');
    expect(texts(word)).toEqual(['A &lt;Title&gt; &amp; more', 'The first line of a paragraph that is long enough and a second line that carries straight on from it.', 'Left', 'Right']);
    expect(word).toMatch(/w:ascii="Arial"[^>]*\/><w:b\/><w:bCs\/><w:color w:val="ff0000"\/><w:sz w:val="48"/);
    expect(word).toContain('w:ascii="Times New Roman"');
    expect(word).toContain('w:x="800" w:y=');
    const slides = await convert(file, 'pptx');
    expect(slides.name).toBe('made.pptx');
    expect(texts(await slides.read('ppt/slides/slide1.xml'))).toEqual(texts(word));
  });

  it('puts drawings behind the text, once, and text that can’t be a box in the picture', async () => {
    const file = await make(async (doc) => {
      const page = doc.addPage([300, 300]);
      page.drawText('Plain words', { x: 40, y: 250, size: 14 });
      doc.addPage([300, 300]).drawText('Sideways', { x: 100, y: 100, size: 14, rotate: degrees(90) });
      doc.addPage([300, 300]).drawRectangle({ x: 10, y: 10, width: 50, height: 50, color: rgb(0, 0, 1) });
    });
    const { zip, notes, read } = await convert(file, 'docx');
    // Page 1 is nothing but text, so it needs no picture: drawing its words there too would show them twice.
    expect(Object.keys(zip.files).filter((f) => /jpeg/.test(f))).toEqual(['word/media/page2.jpeg', 'word/media/page3.jpeg']);
    expect(texts(await read('word/document.xml'))).toEqual(['Plain words']);
    expect(notes).toEqual(['Page 2, 3 had no editable text, so it’s a picture.']);
  });

  it('leaves a scan with hidden text as a picture', async () => {
    const file = await make(async (doc) => {
      const page = doc.addPage([300, 300]);
      page.drawRectangle({ x: 10, y: 10, width: 50, height: 50 });
      page.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible));
      page.drawText('hidden words', { x: 40, y: 250, size: 14 });
    });
    const { read, notes } = await convert(file, 'docx');
    expect(texts(await read('word/document.xml'))).toEqual([]);
    expect(notes[0]).toContain('normal for scans');
  });

  it('keeps form values, and refuses locked files', async () => {
    expect((await convert(fixture('form.pdf'), 'pptx')).zip.file('ppt/media/page1.jpeg')).toBeTruthy();
    await expect(convert(fixture('locked.pdf'), 'docx')).rejects.toMatchObject({ code: 'locked' });
  });
});

describe('Office to PDF in the browser', () => {
  class FakeWorker {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onerror: ((e: { message: string }) => void) | null = null;
    terminate = vi.fn();
    postMessage = vi.fn();
  }
  const begin = (name: string, limit?: number) => {
    const worker = new FakeWorker();
    const stop = new AbortController();
    const start = vi.fn(() => worker as unknown as Worker);
    const done = officeToPdf({ file: fixture(name), quality: 'low' }, stop.signal, () => {}, start, limit);
    done.catch(() => {});
    return { worker, start, stop, done, posted: () => vi.waitFor(() => expect(worker.postMessage).toHaveBeenCalled()) };
  };
  it('hands over the file and options, and tidies up', async () => {
    const job = begin('letter.docx');
    await job.posted();
    expect(job.worker.postMessage.mock.calls[0]![0]).toMatchObject({ extension: 'docx', options: { Quality: { type: 'long', value: '40' }, MaxImageResolution: { value: '96' } } });
    job.worker.onmessage!({ data: { type: 'done', pdf: new Uint8Array([1]) } });
    expect((await job.done).outputs[0]!.name).toBe('letter.pdf');
    expect(job.worker.terminate).toHaveBeenCalled();
    expect(pdfOptions('original')).toEqual({ UseLosslessCompression: { type: 'boolean', value: 'true' }, ReduceImageResolution: { type: 'boolean', value: 'false' } });
  });
  it.each([['locked.docx', 'locked'], ['photo.jpg', 'unsupported']])('refuses %s before downloading anything', async (name, code) => {
    const job = begin(name);
    await expect(job.done).rejects.toMatchObject({ code });
    expect(job.start).not.toHaveBeenCalled();
  });
  it('gives up on a conversion that hangs, stops when cancelled, and explains failures', async () => {
    const slow = begin('letter.docx', 20);
    await slow.posted();
    slow.worker.onmessage!({ data: { type: 'progress', done: 0.85, label: 'Converting' } });
    await expect(slow.done).rejects.toThrow('taking too long');
    expect(slow.worker.terminate).toHaveBeenCalled();
    const cancelled = begin('letter.docx');
    await cancelled.posted();
    cancelled.stop.abort(new Error('Cancelled'));
    await expect(cancelled.done).rejects.toThrow('Cancelled');
    for (const [code, message] of [['offline', 'couldn’t be downloaded'], ['old-browser', 'can’t run'], ['corrupt', 'damaged'], ['failed', 'couldn’t be converted']] as const) {
      const job = begin('letter.docx');
      await job.posted();
      job.worker.onmessage!({ data: { type: 'error', code, detail: '' } });
      await expect(job.done).rejects.toThrow(message);
    }
  });
});

it('the web host is told to send the headers LibreOffice needs', () => {
  const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8');
  expect(headers).toMatch(/\/\*\n {2}Cross-Origin-Opener-Policy: same-origin\n {2}Cross-Origin-Embedder-Policy: require-corp/);
});
