import { BASELINE, cssFont, LINE_HEIGHT, outline, ownLetters, toSvg, type Item, type OwnPicture, type TextItem } from '../../lib/edit';
import { useOwnFamily, useOwnPicture } from './pageFonts';

/** One item, drawn in its own frame exactly as it will be in the file. */
export function ItemView({ item }: { item: Item }) {
  if (item.kind === 'image' && item.own) return <OwnPictureView own={item.own} w={item.w} h={item.h} />;
  if (item.kind === 'image') return <image href={item.src} width={item.w} height={item.h} preserveAspectRatio="none" />;
  if (item.kind === 'text') return <TextView item={item} />;
  const d = toSvg(outline(item));
  if (item.kind === 'highlight') return <path d={d} fill={item.color} style={{ mixBlendMode: 'multiply' }} />;
  if ('fill' in item && item.fill) return <path d={d} fill={item.color} />;
  return <path d={d} fill="none" stroke={item.color} strokeWidth={item.width} strokeLinecap="round" strokeLinejoin="round" />;
}

function OwnPictureView({ own, w, h }: { own: OwnPicture; w: number; h: number }) {
  const url = useOwnPicture(own);
  return url && <image href={url} width={w} height={h} preserveAspectRatio="none" />;
}

function TextView({ item }: { item: TextItem }) {
  const { style, family } = cssFont(item);
  const own = useOwnFamily(item.font);
  const letters = ownLetters(item);
  if (letters) {
    const { stretch, slant, italic } = item.font!;
    return letters.map((line, i) => (
      <text key={i} transform={`matrix(${stretch} 0 ${-slant} 1 0 ${item.size * (BASELINE + i * LINE_HEIGHT)})`} fontFamily={own ?? family} fontSize={item.size} fill={item.color} opacity={item.opacity}
        // The PDF's own font is already bold or slanted.
        fontWeight={!own && item.bold ? 700 : 400} fontStyle={!own && italic ? 'italic' : 'normal'} style={{ whiteSpace: 'pre', fontVariantLigatures: 'none' }}>
        {line.slice(0, -1).map(({ text, char, x }, j) => <tspan key={j} x={x / stretch} y={0}>{own ? char : text}</tspan>)}
      </text>
    ));
  }
  return (
    <text fontFamily={family} fontSize={item.size} fontWeight={item.bold ? 700 : 400} fontStyle={style.includes('italic') ? 'italic' : 'normal'} fill={item.color} opacity={item.opacity} style={{ whiteSpace: 'pre' }}>
      {item.lines.map((line, i) => <tspan key={i} x={0} y={item.size * (BASELINE + i * LINE_HEIGHT)}>{line}</tspan>)}
    </text>
  );
}
