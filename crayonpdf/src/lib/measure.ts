import { cssFont, LINE_HEIGHT, ownLetters, wrapText, type Item, type TextItem } from './edit';

let ctx: CanvasRenderingContext2D | null = null;

export function textWidth(text: string, size: number, bold = false, font?: TextItem['font']) {
  ctx ??= document.createElement('canvas').getContext('2d')!;
  const { style, family } = cssFont({ bold, font });
  ctx.font = `${style}100px ${family}`; // measured large, because small sizes are rounded
  return (ctx.measureText(text).width / 100) * size;
}

/** Wrap a text box's words to its width, and make it as tall as its lines. Other items pass through. */
export function fitText<T extends Item>(item: T): T {
  if (item.kind !== 'text') return item;
  if (item.font) {
    // The PDF's own words aren't in a box. They take the width they need, up to the edge of the page.
    const measure = (text: string) => ownLetters({ ...item, lines: [text] })?.[0]!.at(-1)!.x ?? textWidth(text, item.size, item.bold, item.font);
    const lines = wrapText(item.text, item.font.room, measure);
    return { ...item, lines, w: Math.max(item.size * 0.5, ...lines.map(measure)), h: lines.length * item.size * LINE_HEIGHT };
  }
  const lines = wrapText(item.text, item.w, (text) => textWidth(text, item.size, item.bold));
  return { ...item, lines, h: lines.length * item.size * LINE_HEIGHT };
}
