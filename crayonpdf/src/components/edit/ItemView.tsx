import { BASELINE, FONT, LINE_HEIGHT, outline, toSvg, type Item } from '../../lib/edit';

/** One item, drawn in its own frame exactly as it will be in the file. */
export function ItemView({ item }: { item: Item }) {
  if (item.kind === 'image') return <image href={item.src} width={item.w} height={item.h} preserveAspectRatio="none" />;
  if (item.kind === 'text') {
    return (
      <text fontFamily={FONT} fontSize={item.size} fontWeight={item.bold ? 700 : 400} fill={item.color} opacity={item.opacity} style={{ whiteSpace: 'pre' }}>
        {item.lines.map((line, i) => <tspan key={i} x={0} y={item.size * (BASELINE + i * LINE_HEIGHT)}>{line}</tspan>)}
      </text>
    );
  }
  const d = toSvg(outline(item));
  if (item.kind === 'highlight') return <path d={d} fill={item.color} style={{ mixBlendMode: 'multiply' }} />;
  if ('fill' in item && item.fill) return <path d={d} fill={item.color} />;
  return <path d={d} fill="none" stroke={item.color} strokeWidth={item.width} strokeLinecap="round" strokeLinejoin="round" />;
}
