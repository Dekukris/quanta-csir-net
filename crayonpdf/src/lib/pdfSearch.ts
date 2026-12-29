/** Part of one text piece: which piece, and from and to which of its letters. */
export interface HitPart {
  piece: number;
  start: number;
  end: number;
}

const MARKS = /[\u0300-\u036f\u00ad\u200b-\u200d\ufeff]/g;
/** One letter as search sees it: no case, no accents, plain quotes and dashes, ligatures taken apart. */
const plain = (letter: string) =>
  letter.normalize('NFKD').toLowerCase().replace(MARKS, '').replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[‐-―−]/g, '-').replace(/\s/g, ' ');
export const foldQuery = (text: string) => [...text].map(plain).join('').replace(/ +/g, ' ').trim();

export interface SearchablePage {
  text: string;
  /** For every letter of `text`, where it came from. */
  from: HitPart[];
}

/** A page's pieces as one text, so words split over pieces or lines are found too. */
export function searchable(pieces: { text: string; ends: boolean }[]): SearchablePage {
  let text = '';
  const from: HitPart[] = [];
  const put = (letters: string, part: HitPart) => {
    for (const letter of letters) {
      if (letter === ' ' && (text === '' || text.endsWith(' '))) continue;
      text += letter;
      for (let i = 0; i < letter.length; i++) from.push(part);
    }
  };
  pieces.forEach((p, piece) => {
    let at = 0;
    for (const letter of p.text) {
      put(plain(letter), { piece, start: at, end: at + letter.length });
      at += letter.length;
    }
    if (p.ends) put(' ', { piece, start: at, end: at });
  });
  return { text, from };
}

/** Every place the folded query appears. */
export function find({ text, from }: SearchablePage, query: string): HitPart[][] {
  const hits: HitPart[][] = [];
  if (!query) return hits;
  for (let at = text.indexOf(query); at >= 0; at = text.indexOf(query, at + query.length)) {
    const parts: HitPart[] = [];
    for (const { piece, start, end } of from.slice(at, at + query.length)) {
      const last = parts.at(-1);
      if (last?.piece === piece) last.end = Math.max(last.end, end);
      else parts.push({ piece, start, end });
    }
    hits.push(parts.filter((p) => p.end > p.start));
  }
  return hits;
}
