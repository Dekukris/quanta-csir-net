import { useEffect, useMemo, useState } from 'react';
import { find, foldQuery, searchable, type HitPart, type SearchablePage } from '../../lib/pdfSearch';
import type { PageText } from '../../lib/processors/pageText';

export interface Hit {
  page: number;
  parts: HitPart[];
}

/** Looks through the file page by page, so the first results show while the rest is still being read. */
export function useSearch(query: string, pageCount: number, text: (index: number) => Promise<PageText>, startPage: () => number) {
  const [hits, setHits] = useState<Hit[]>([]);
  const [current, setCurrent] = useState(-1);
  const [searching, setSearching] = useState(false);
  /** False once every page was read and none had any text: a scan. */
  const [hasText, setHasText] = useState(true);
  const [pages] = useState(() => new Map<number, SearchablePage>());
  const wanted = foldQuery(query);

  useEffect(() => {
    setHits([]);
    setCurrent(-1);
    setSearching(!!wanted);
    if (!wanted) return;
    let live = true;
    const run = async () => {
      const from = startPage();
      const found: Hit[] = [];
      let chosen = -1;
      let shown = 0;
      let any = false;
      let painted = performance.now();
      const show = () => {
        painted = performance.now();
        if (found.length > shown) setHits([...found]);
        shown = found.length;
        setCurrent((now) => (now < 0 ? chosen : now));
      };
      for (let page = 0; page < pageCount; page++) {
        let content = pages.get(page);
        if (!content) {
          content = searchable(await text(page).then((t) => t.pieces, () => []));
          pages.set(page, content);
        }
        if (!live) return;
        any ||= content.text.trim() !== '';
        const here = find(content, wanted);
        if (chosen < 0 && here.length && page >= from) chosen = found.length;
        for (const parts of here) found.push({ page, parts });
        if (performance.now() - painted > 150) {
          show();
          await new Promise((resolve) => setTimeout(resolve)); // Let the screen keep up on long files.
          if (!live) return;
        }
      }
      if (chosen < 0 && found.length) chosen = 0;
      show();
      setHasText(any);
      setSearching(false);
    };
    const timer = setTimeout(() => void run(), 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted, pageCount, text, pages, startPage]);

  /** What each page has to mark. A page's list only changes when its own marks do. */
  const byPage = useMemo(() => {
    const all = new Map<number, { parts: HitPart[]; current: boolean }[]>();
    hits.forEach((hit, i) => {
      const list = all.get(hit.page) ?? [];
      list.push({ parts: hit.parts, current: i === current });
      all.set(hit.page, list);
    });
    return all;
  }, [hits, current]);
  const step = (by: 1 | -1) => hits.length > 0 && setCurrent((now) => (Math.max(now, 0) + by + hits.length) % hits.length);
  return { hits, current, byPage, searching, hasText, wanted, step };
}
