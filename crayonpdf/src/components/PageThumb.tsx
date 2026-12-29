import { useEffect, useState } from 'react';
import type { Thumbnailer } from '../lib/thumbs';
import { cx, useSeen } from './ui';

/** A small preview of one page, drawn when it scrolls into view. Decorative: the number next to it is the label. */
export function PageThumb({ thumbs, doc, index, className }: { thumbs: Thumbnailer; doc: string; index: number; className?: string }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!seen) return;
    let live = true;
    thumbs.page(doc, index).then((u) => live && setUrl(u), () => {});
    return () => {
      live = false;
    };
  }, [seen, thumbs, doc, index]);
  return (
    <span ref={ref} className={cx('grid place-items-center overflow-hidden rounded-md', className)}>
      {url ? (
        <img src={url} alt="" className="max-h-full max-w-full rounded-sm border border-line bg-white" data-testid="page-thumb" />
      ) : (
        <span className="aspect-[3/4] h-full max-w-full rounded-sm border border-line bg-tile" />
      )}
    </span>
  );
}
