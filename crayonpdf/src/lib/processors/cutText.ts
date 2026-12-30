import { PDFArray, PDFDict, PDFName, PDFRawStream, PDFRef, PDFStream, decodePDFRawStream, type PDFDocument, type PDFObject, type PDFPage } from 'pdf-lib';
import { START, times, type Matrix } from './matrix';
import { samePlace } from './pictures';
import type { Show } from './textRuns';

/** Turn bytes into text one to one, and back. */
const toText = (bytes: Uint8Array) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return text;
};
const toBytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

interface Edit { from: number; to: number; text: string }
const SPACE = /[\0\t\n\f\r ]/;
const DELIMITER = /[\0\t\n\f\r ()<>[\]{}/%]/;

/** Read a page's instructions one at a time, with where their operands start. */
function* instructions(src: string): Generator<{ op: string; from: number; at: number; to: number; operands: { from: number; to: number }[] }> {
  let i = 0;
  let operands: { from: number; to: number }[] = [];
  const string = () => {
    let depth = 0;
    do {
      if (src[i] === '\\') i++;
      else if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
      i++;
    } while (depth && i < src.length);
  };
  /** An operand that isn't a plain word, with anything nested in it. */
  const group = () => {
    let depth = 0;
    do {
      if (src[i] === '(') {
        string();
        continue;
      }
      if (src[i] === '%') {
        while (i < src.length && !/[\r\n]/.test(src[i]!)) i++;
        continue;
      }
      if (src[i] === '[') depth++;
      else if (src[i] === ']') depth--;
      else if (src.startsWith('<<', i)) {
        depth++;
        i++;
      } else if (src.startsWith('>>', i)) {
        depth--;
        i++;
      } else if (src[i] === '<') while (i < src.length && src[i] !== '>') i++;
      i++;
    } while (depth > 0 && i < src.length);
  };
  while (i < src.length) {
    const c = src[i]!;
    if (SPACE.test(c)) {
      i++;
      continue;
    }
    if (c === '%') {
      while (i < src.length && !/[\r\n]/.test(src[i]!)) i++;
      continue;
    }
    const from = i;
    if (c === '(') string();
    else if (c === '[' || c === '<') group();
    else {
      i++;
      if (c !== ']' && c !== '>' && c !== '{' && c !== '}' && c !== ')') while (i < src.length && !DELIMITER.test(src[i]!)) i++;
      const word = src.slice(from, i);
      if (!/^[/+\-.\d]/.test(word) && word !== 'true' && word !== 'false' && word !== 'null') {
        if (word === 'BI') {
          // A small picture written into the page. Its bytes can look like anything, so find where it really ends.
          const data = /\sID\s/g;
          data.lastIndex = i;
          const start = data.exec(src)?.index ?? i;
          const end = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ](?:[\t\n\r -~]{0,12}$|[\t\n\r -~]{12})|$)/g;
          end.lastIndex = start + 4;
          const found = end.exec(src);
          i = found ? found.index + 3 : src.length;
        }
        yield { op: word, from: operands[0]?.from ?? from, at: from, to: i, operands };
        operands = [];
        continue;
      }
    }
    operands.push({ from, to: i });
  }
}

export interface Cut {
  /** The font each piece of text used, or null, with no text changed, if the page isn't written the way it was read. */
  fonts: Map<number, string> | null;
  /** For each picture asked for, its name on the page, or null if it wasn't found. */
  pictures: (string | null)[];
  /** Pictures the page still draws elsewhere. */
  left: Set<string>;
}
/** A picture to look for, by where the file draws it, and whether to take it out. */
export interface Wanted { at: Matrix; out: boolean }

/** Take text and pictures out of a page for good. Text is replaced by an instruction to only move along. */
export function cutOut(doc: PDFDocument, page: PDFPage, shows: Show[], expected: number, wanted: Wanted[] = []): Cut {
  const nothing: Cut = { fonts: null, pictures: wanted.map(() => null), left: new Set() };
  const { node } = page;
  const key = PDFName.of('Contents');
  const held = node.get(key);
  const contents = node.lookup(key);
  const refs = contents instanceof PDFArray ? contents.asArray() : held ? [held] : [];
  const streams = refs.map((r) => (r instanceof PDFRef ? doc.context.lookup(r) : r)).filter((s) => s instanceof PDFStream);
  let src: string;
  try {
    src = streams.map((s) => toText(s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : (s as PDFStream & { getUnencodedContents(): Uint8Array }).getUnencodedContents())).join('\n');
  } catch {
    return nothing; // packed in a way pdf-lib can't open
  }

  const gone = new Map(shows);
  const uses = new Map<number, string>();
  const edits: Edit[] = [];
  let font = '';
  const fonts: string[] = [];
  const marks: { from: number; to: number; text: string; done: boolean }[] = [];
  let index = 0;
  const pictures: Cut['pictures'] = nothing.pictures;
  const pulls: Edit[] = [];
  const objects = page.node.Resources()?.lookup(PDFName.of('XObject'));
  const isPicture = (name: string) => {
    const object = objects instanceof PDFDict && wanted.length ? objects.lookup(PDFName.of(name)) : null;
    return object instanceof PDFStream && object.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image');
  };
  let place = START;
  const places: Matrix[] = [];
  for (const { op, from, at, to, operands } of instructions(src)) {
    if (op === 'q') {
      fonts.push(font);
      places.push(place);
    } else if (op === 'Q') {
      font = fonts.pop() ?? font;
      place = places.pop() ?? place;
    } else if (op === 'cm') place = times(place, operands.slice(-6).map((o) => Number(src.slice(o.from, o.to))) as Matrix);
    else if (op === 'Do') {
      const name = src.slice(operands.at(-1)?.from ?? at, operands.at(-1)?.to ?? at).slice(1);
      const found = wanted.flatMap((w, i) => (samePlace(w.at, place) ? [i] : []));
      if (!found.some((i) => wanted[i]!.out)) nothing.left.add(name);
      if (!found.length || !isPicture(name)) continue;
      for (const i of found) pictures[i] = name;
      if (found.some((i) => wanted[i]!.out)) pulls.push({ from, to, text: '' });
    }
    else if (op === 'Tf') font = src.slice(operands.at(-2)?.from ?? at, operands.at(-2)?.to ?? at).slice(1);
    else if (op === 'BDC' || op === 'BMC') marks.push({ from, to, text: src.slice(from, to), done: false });
    else if (op === 'EMC') marks.pop();
    else if (op === 'Tj' || op === 'TJ' || op === "'" || op === '"') {
      if (!font) continue; // nothing is shown without one
      const along = gone.get(index);
      if (along !== undefined) {
        uses.set(index, font);
        const part = (n: number) => src.slice(operands.at(n)?.from ?? at, operands.at(n)?.to ?? at);
        const before = op === "'" ? 'T* ' : op === '"' ? `${part(-3)} Tw ${part(-2)} Tc T* ` : '';
        edits.push({ from, to, text: `${before}[${Math.round(-along * 1000) / 1000}] TJ` });
        // The same words can be written a second time, for screen readers and copying.
        for (const mark of marks) {
          if (mark.done || !mark.text.includes('/ActualText')) continue;
          mark.done = true;
          edits.push({ from: mark.from, to: mark.to, text: `${/^\/[^\s<[(/]+/.exec(mark.text)?.[0] ?? '/Span'} BMC` });
        }
      }
      index++;
    }
  }
  const known = index === expected && uses.size === gone.size;
  const cut: Cut = { fonts: known ? uses : null, pictures, left: nothing.left };
  if (!known) edits.length = 0;
  edits.push(...pulls);
  if (!edits.length) return cut;

  let out = '';
  let at = 0;
  for (const edit of edits.sort((a, b) => a.from - b.from)) {
    out += src.slice(at, edit.from) + edit.text;
    at = edit.to;
  }
  out += src.slice(at);
  node.set(key, doc.context.register(doc.context.flateStream(toBytes(out))));
  // The old instructions still hold the words, so they mustn't stay behind in the file.
  const others = new Set(doc.getPages().filter((p) => p !== page).flatMap(({ node: n }) => {
    const c = n.lookup(key);
    return [n.get(key), ...(c instanceof PDFArray ? c.asArray() : [])];
  }));
  for (const ref of [held, ...refs]) if (ref instanceof PDFRef && !others.has(ref)) doc.context.delete(ref);
  return cut;
}

/** How a font's letters are written in the page: this many bytes each. Null when that takes its own table to know. */
export function bytesPerLetter(page: PDFPage, name: string): 1 | 2 | null {
  const all = page.node.Resources()?.lookup(PDFName.of('Font'));
  const font = all instanceof PDFDict ? all.lookup(PDFName.of(name)) : null;
  if (!(font instanceof PDFDict)) return null;
  if (font.lookup(PDFName.of('Subtype')) !== PDFName.of('Type0')) return 1;
  const encoding = font.lookup(PDFName.of('Encoding'));
  return encoding === PDFName.of('Identity-H') ? 2 : null;
}

/**
 * Take pictures that are no longer drawn out of the file. Gives how many had to stay, because another page has them too.
 */
export function dropPictures(doc: PDFDocument, page: PDFPage, names: string[]): number {
  const [resources, key] = [page.node.Resources(), PDFName.of('XObject')];
  const objects = resources?.lookup(key);
  if (!resources || !(objects instanceof PDFDict)) return 0;
  // Pages often share these lists, so this page gets its own.
  const own = objects.clone(doc.context);
  const refs: PDFRef[] = [];
  for (const name of new Set(names)) {
    const ref = own.get(PDFName.of(name));
    own.delete(PDFName.of(name));
    if (!(ref instanceof PDFRef)) continue;
    refs.push(ref);
    const mask = (doc.context.lookup(ref) as PDFStream).dict.get(PDFName.of('SMask'));
    if (mask instanceof PDFRef) refs.push(mask);
  }
  const list = resources.clone(doc.context);
  list.set(key, own);
  page.node.set(PDFName.of('Resources'), list);

  const seen = new Set<PDFObject>();
  const { Root, Info } = doc.context.trailerInfo;
  const queue: (PDFObject | undefined)[] = [Root, Info];
  while (queue.length) {
    const next = queue.pop();
    if (!next || seen.has(next)) continue;
    if (next instanceof PDFRef) {
      seen.add(next);
      queue.push(doc.context.lookup(next));
    } else if (next instanceof PDFArray) queue.push(...next.asArray());
    else if (next instanceof PDFDict) queue.push(...next.values());
    else if (next instanceof PDFStream) queue.push(...next.dict.values());
  }
  const stay = refs.filter((ref) => seen.has(ref));
  for (const ref of refs) if (!seen.has(ref)) doc.context.delete(ref);
  return stay.length;
}
