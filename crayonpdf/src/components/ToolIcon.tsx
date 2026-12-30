import { Fragment } from 'react';
import type { Tool } from '../tools/registry';

/** The name, free to break after a slash where there's little room. */
export const ToolName = ({ tool }: { tool: Tool }) => tool.name.split('/').map((part, i) => <Fragment key={part}>{i > 0 && <>/<wbr /></>}{part}</Fragment>);

export function ToolIcon({ tool, className = 'size-14' }: { tool: Tool; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={`crayon ${className}`} style={{ '--crayon': tool.color } as React.CSSProperties} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path className="scribble" strokeWidth="6" d="M6 15 17 6 8 26 31 6 9 38 41 9 17 43 43 20 29 43 43 34" />
      <path transform="translate(8 8) scale(1.333)" strokeWidth="1.9" d={tool.icon} />
    </svg>
  );
}

/** Roughens stroke edges so they look drawn with wax on paper. Rendered once, used by every icon. */
export const WaxFilter = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true">
    <filter id="wax" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.45" numOctaves="2" seed="4" result="grain" />
      <feDisplacementMap in="SourceGraphic" in2="grain" scale="4" />
    </filter>
  </svg>
);
