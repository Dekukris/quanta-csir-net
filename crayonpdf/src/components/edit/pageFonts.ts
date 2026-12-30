import { createContext, useContext, useEffect, useState } from 'react';
import type { Box, OwnFont, OwnPicture } from '../../lib/edit';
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

/** Object URL of one of the PDF's own pictures, once it's ready. */
export function useOwnPicture(own: OwnPicture | undefined): string | null {
  const from = useContext(PageFonts);
  const key = from && own ? `${from.doc}/${own.src}/${own.at.join()}` : null;
  const [ready, setReady] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    if (!key || !from || !own || ready?.key === key) return;
    let live = true;
    from.thumbs.picture(from.doc, own, ownBox(own)).then((url) => live && setReady({ key, url }), () => {});
    return () => {
      live = false;
    };
  }, [key, from, own, ready]);
  return ready && ready.key === key ? ready.url : null;
}
/** Where the picture was in the file, whatever has been done to it since. */
export function ownBox({ at, crop }: OwnPicture): Box {
  const [w, h] = [Math.hypot(at[0], at[1]), Math.hypot(at[2], at[3])];
  const { x, y, w: cw, h: ch } = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const down = 1 - y;
  return { x: at[4] + at[0] * x + at[2] * down, y: at[5] + at[1] * x + at[3] * down, w: w * cw, h: h * ch, angle: (Math.atan2(at[1], at[0]) * 180) / Math.PI };
}
