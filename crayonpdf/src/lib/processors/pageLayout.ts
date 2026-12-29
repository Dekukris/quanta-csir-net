import type { PDFPageProxy } from 'pdfjs-dist';

/** A stretch of text in one style. */
export interface Run {
  text: string;
  font: string;
  size: number;
  bold: boolean;
  italic: boolean;
  /** "#rrggbb" */
  color: string;
}
/** A paragraph, or a piece of one, where it stands on the page. In points, from the top-left corner. */
export interface TextBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Distance between lines. */
  pitch: number;
  runs: Run[];
}
export interface PageLayout {
  width: number;
  height: number;
  boxes: TextBox[];
  /** Whether to draw one step of the page into its background picture. Leaves out text that's in `boxes`. */
  inBackground: (step: number) => boolean;
}

type Matrix = [number, number, number, number, number, number];
const times = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
/** Upright, left to right. */
const isLevel = (m: Matrix) => m[0] > 0 && Math.abs(m[1]) < Math.abs(m[0]) * 0.02;

interface Shown {
  step: number;
  x: number;
  y: number;
  text: string;
  color: string;
  level: boolean;
  invisible: boolean;
}

/** Follow the page's drawing steps to learn where each piece of text is drawn, its colour, and which way it runs. */
function followText(list: { fnArray: number[]; argsArray: unknown[] }, ops: Record<string, number>, viewport: Matrix): Shown[] {
  const shown: Shown[] = [];
  const start = { at: viewport, color: '#000000', mode: 0, leading: 0 };
  let now = { ...start };
  const saved: (typeof start)[] = [];
  let line: Matrix = [1, 0, 0, 1, 0, 0];
  let annotation = false;
  const move = (x: number, y: number) => (line = times(line, [1, 0, 0, 1, x, y]));
  list.fnArray.forEach((fn, step) => {
    const args = (list.argsArray[step] ?? []) as never[];
    switch (fn) {
      case ops.save: saved.push({ ...now }); break;
      case ops.restore: now = saved.pop() ?? now; break;
      case ops.transform: now.at = times(now.at, [...(args as Iterable<number>)] as Matrix); break;
      case ops.paintFormXObjectBegin:
        saved.push({ ...now });
        if (args[0]) now.at = times(now.at, [...(args[0] as Iterable<number>)] as Matrix);
        break;
      case ops.paintFormXObjectEnd: now = saved.pop() ?? now; break;
      case ops.beginAnnotation: annotation = true; break;
      case ops.endAnnotation: annotation = false; break;
      case ops.beginText: line = [1, 0, 0, 1, 0, 0]; break;
      case ops.setTextMatrix: line = [...((typeof args[0] === 'number' ? args : args[0]) as Iterable<number>)] as Matrix; break;
      case ops.setLeading: now.leading = -args[0]!; break;
      case ops.setLeadingMoveText: now.leading = args[1]!; move(args[0]!, args[1]!); break;
      case ops.moveText: move(args[0]!, args[1]!); break;
      case ops.nextLine: move(0, now.leading); break;
      case ops.setTextRenderingMode: now.mode = args[0]!; break;
      case ops.setFillRGBColor: now.color = toHex(args); break;
      case ops.setFillColorN: case ops.setFillTransparent: now.color = '#000000'; break;
      case ops.nextLineShowText: case ops.nextLineSetSpacingShowText: move(0, now.leading); // falls through
      case ops.showText: case ops.showSpacedText: {
        if (annotation) break; // form fields and stamps stay in the picture
        const m = times(now.at, line);
        const glyphs = (args.at(-1) ?? []) as (number | { unicode?: string } | null)[];
        const text = glyphs.map((g) => (g && typeof g === 'object' ? g.unicode ?? '' : '')).join('').trim();
        shown.push({ step, x: m[4], y: m[5], text, color: now.color, level: isLevel(m), invisible: now.mode === 3 });
        break;
      }
    }
  });
  return shown;
}
const toHex = (args: unknown[]) =>
  typeof args[0] === 'string' ? args[0].slice(0, 7) : `#${args.slice(0, 3).map((v) => Math.round(Number(v)).toString(16).padStart(2, '0')).join('')}`;

interface Line {
  x: number;
  /** Baseline. */
  y: number;
  right: number;
  size: number;
  runs: Run[];
}

/** Find a page's text, joined into paragraphs, and say what's left to draw as a picture. */
export async function readLayout(page: PDFPageProxy, ops: Record<string, number>): Promise<PageLayout> {
  const viewport = page.getViewport({ scale: 1 });
  const toPage = viewport.transform as Matrix;
  const [list, content] = await Promise.all([page.getOperatorList(), page.getTextContent()]);
  const shown = followText(list, ops, toPage);
  // Invisible text lies over a scan. The scan is what people see, so that page stays a picture.
  const readable = shown.filter((s) => !s.invisible);
  await Promise.all(Object.keys(content.styles).map((id) => fontLoaded(page, id)));
  const taken = new Set(readable.filter((s) => s.level).map((s) => s.step));

  const lines: Line[] = [];
  for (const item of readable.length ? content.items : []) {
    if (!('str' in item) || !item.str) continue;
    const m = times(toPage, item.transform as Matrix);
    if (!isLevel(m)) continue;
    const [x, y, size] = [m[4], m[5], Math.hypot(m[2], m[3])];
    if (!size) continue;
    const last = lines.at(-1);
    const gap = last ? x - last.right : 0;
    const joins = !!last && Math.abs(y - last.y) < size * 0.3 && gap > -size * 0.5 && gap < size;
    if (!item.str.trim()) {
      // A wide gap is a table's or a list's, not a space between words.
      if (item.width > size) continue;
      if (joins && !last.runs.at(-1)!.text.endsWith(' ')) last.runs.at(-1)!.text += ' ';
      if (joins) last.right = Math.max(last.right, x + item.width);
      continue;
    }
    const style = { size, ...fontOf(page, item.fontName, content.styles[item.fontName]?.fontFamily) };
    const runs = byColor(item.str, readable, x, y, item.width, size).map(({ text, color }): Run => ({ ...style, text, color }));
    const run = runs[0]!;
    if (!joins) {
      lines.push({ x, y, right: x + item.width, size, runs });
      continue;
    }
    const before = last.runs.at(-1)!;
    if (gap > size * 0.15 && !before.text.endsWith(' ') && !run.text.startsWith(' ')) before.text += ' ';
    runs.forEach((r) => append(last.runs, r));
    last.right = Math.max(last.right, x + item.width);
    last.size = Math.max(last.size, size);
  }
  return { width: viewport.width, height: viewport.height, boxes: fixHindi(paragraphs(lines)), inBackground: (step) => !taken.has(step) };
}

const sameStyle = (a: Run, b: Run) => a.font === b.font && Math.abs(a.size - b.size) < 0.3 && a.bold === b.bold && a.italic === b.italic && a.color === b.color;
function append(runs: Run[], run: Run) {
  const last = runs.at(-1);
  if (last && sameStyle(last, run)) last.text += run.text;
  else runs.push(run);
}

const textOf = (line: Line) => line.runs.map((r) => r.text).join('');

/** Lines that follow on from each other become one paragraph, so its text flows when it's edited. */
function paragraphs(lines: Line[]): TextBox[] {
  const groups: Line[][] = [];
  for (const line of lines) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last && follows(group, last, line)) group.push(line);
    else groups.push([line]);
  }
  return groups.map((group) => {
    const [first, second] = [group[0]!, group[1]];
    const runs: Run[] = [];
    group.forEach((line, i) => {
      if (i > 0 && !/\s$/.test(runs.at(-1)!.text)) runs.at(-1)!.text += ' ';
      line.runs.forEach((run) => append(runs, { ...run }));
    });
    runs.at(-1)!.text = runs.at(-1)!.text.trimEnd();
    const pitch = second ? (group.at(-1)!.y - first.y) / (group.length - 1) : first.size * 1.2;
    const x = Math.min(...group.map((l) => l.x));
    return { x, y: first.y - first.size * 0.8 - (pitch - first.size) / 2, w: Math.max(...group.map((l) => l.right)) - x, h: pitch * group.length, pitch, runs };
  });
}
function follows(group: Line[], last: Line, line: Line) {
  const pitch = line.y - last.y;
  const usual = group.length > 1 ? last.y - group.at(-2)!.y : pitch;
  const right = Math.max(line.right, ...group.map((l) => l.right));
  return Math.abs(line.size - last.size) < 0.5
    && pitch > line.size * 0.8 && pitch < line.size * 1.8 && Math.abs(pitch - usual) < line.size * 0.15
    && Math.abs(line.x - last.x) < line.size * (group.length > 1 ? 0.3 : 2.5) // a first line may be indented
    && last.right > right - line.size * 5 // a short line ends its paragraph
    && textOf(last).length > 30 // addresses, lists and table cells keep their lines
    && last.runs[0]!.bold === line.runs[0]!.bold;
}

/** pdf.js joins neighbouring text whatever its colour, so match it up with what was drawn on that line. */
function byColor(text: string, shown: Shown[], x: number, y: number, width: number, size: number): { text: string; color: string }[] {
  const row = shown.filter((s) => s.level && Math.abs(s.y - y) < size * 0.2 && s.x < x + width).sort((a, b) => a.x - b.x);
  const first = row.findLastIndex((s) => s.x <= x + 1);
  const parts = [{ from: 0, color: row[Math.max(0, first)]?.color ?? '#000000' }];
  let at = 0;
  for (const s of row.slice(Math.max(0, first))) {
    const found = s.text ? text.indexOf(s.text, at) : -1;
    if (found < 0) continue;
    if (s.color !== parts.at(-1)!.color) parts.push({ from: found, color: s.color });
    at = found + s.text.length;
  }
  return parts.map(({ from, color }, i) => ({ text: text.slice(from, parts[i + 1]?.from), color })).filter((p) => p.text);
}

const CONSONANT = '[\\u0915-\\u0939\\u0958-\\u095f]\\u093c?';
const MISPLACED = new RegExp(`(^|[^\\u0900-\\u097f])\\u093f(?=${CONSONANT})`);
const VISUAL = new RegExp(`\\u093f((?:${CONSONANT}\\u094d)*${CONSONANT})`, 'g');
/**
 * Many PDFs store Hindi in the order it's drawn, with the short i (ि) before its consonant instead of after it.
 * No Hindi word starts with that sign, so one that does gives the whole page away.
 */
function fixHindi(boxes: TextBox[]): TextBox[] {
  const runs = boxes.flatMap((b) => b.runs);
  if (runs.some((r) => MISPLACED.test(r.text))) for (const r of runs) r.text = r.text.replace(VISUAL, '$1\u093f');
  return boxes;
}

const STANDARD: [RegExp, string][] = [
  [/arial|helvetica|liberation ?sans|nimbussan/i, 'Arial'],
  [/times|liberation ?serif|nimbusrom/i, 'Times New Roman'],
  [/courier|liberation ?mono|nimbusmon/i, 'Courier New'],
  [/calibri|carlito/i, 'Calibri'],
  [/cambria|caladea/i, 'Cambria'],
];
/** Fonts arrive a moment after the steps that use them. */
const fontLoaded = (page: PDFPageProxy, id: string) =>
  Promise.race([new Promise((resolve) => void page.commonObjs.get(id, resolve)), new Promise((resolve) => setTimeout(resolve, 3000))]);
function fontOf(page: PDFPageProxy, id: string, fallback = 'sans-serif') {
  let known: { name?: string; bold?: boolean; italic?: boolean } = {};
  if (page.commonObjs.has(id)) known = page.commonObjs.get(id) as typeof known;
  const raw = (known.name ?? '').replace(/^[A-Z]{6}\+/, '');
  const family = raw.replace(/[-,_ ]*(PSMT|PS|MT)?[-,_ ]*(Regular|Roman|Bold|Semi ?Bold|Medium|Light|Black|Italic|Oblique|MT|PSMT)+$/gi, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  const generic = /mono/.test(fallback) ? 'Courier New' : /(^|[^-])serif/.test(fallback.replace('sans-serif', '')) ? 'Times New Roman' : 'Arial';
  return {
    font: STANDARD.find(([pattern]) => pattern.test(raw))?.[1] ?? (/^[A-Za-z][\w ]{2,40}$/.test(family) ? family : generic),
    bold: !!known.bold || /bold|black|heavy/i.test(raw),
    italic: !!known.italic || /italic|oblique/i.test(raw),
  };
}
