import { FONT, LINE_HEIGHT, wrapText, type Item } from './edit';

let ctx: CanvasRenderingContext2D | null = null;

export function textWidth(text: string, size: number, bold = false) {
  ctx ??= document.createElement('canvas').getContext('2d')!;
  ctx.font = `${bold ? 'bold ' : ''}100px ${FONT}`; // measured large, because small sizes are rounded
  return (ctx.measureText(text).width / 100) * size;
}

/** Wrap a text box's words to its width, and make it as tall as its lines. Other items pass through. */
export function fitText<T extends Item>(item: T): T {
  if (item.kind !== 'text') return item;
  const lines = wrapText(item.text, item.w, (text) => textWidth(text, item.size, item.bold));
  return { ...item, lines, h: lines.length * item.size * LINE_HEIGHT };
}
