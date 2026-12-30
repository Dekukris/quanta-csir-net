import { createContext, useContext, useEffect, useState } from 'react';
import type { OwnFont } from '../../lib/edit';
import type { Thumbnailer } from '../../lib/thumbs';

const families = new Map<string, Promise<string | null>>();
/** Load a font that's inside the PDF, so changed text looks the same on screen as it did. Null if there's none to load. */
async function load(thumbs: Thumbnailer, doc: string, { src, show }: OwnFont, family: string) {
  const data = await thumbs.font(doc, src, show);
  if (!data?.length) return null;
  const face = new FontFace(family, data as Uint8Array<ArrayBuffer>);
  await face.load();
  document.fonts.add(face);
  return family;
}

export const PageFonts = createContext<{ thumbs: Thumbnailer; doc: string } | null>(null);
/** The CSS family to draw with, once it's ready. */
export function useOwnFamily(font: OwnFont | undefined): string | null {
  const from = useContext(PageFonts);
  const key = from && font ? `pdf-${from.doc}-${font.src}-${font.id}`.replace(/[^\w-]/g, '_') : null;
  const [ready, setReady] = useState<{ key: string; family: string | null } | null>(null);
  useEffect(() => {
    if (!key || !from || !font || ready?.key === key) return;
    let live = true;
    let family = families.get(key);
    if (!family) families.set(key, (family = load(from.thumbs, from.doc, font, key).catch(() => null)));
    void family.then((name) => live && setReady({ key, family: name }));
    return () => {
      live = false;
    };
  }, [key, from, font, ready]);
  return ready && ready.key === key ? ready.family : null;
}
