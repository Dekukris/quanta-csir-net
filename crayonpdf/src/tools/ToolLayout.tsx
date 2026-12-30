import type { ReactNode } from 'react';

/** Workspace on the left, options and the run button on the right (below, on phones). */
export function ToolLayout({ children, side }: { children: ReactNode; side: ReactNode }) {
  return (
    <div data-working className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="glass grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[28px] p-4 sm:p-6">{children}</div>
      <div className="glass grid grid-cols-[minmax(0,1fr)] gap-6 rounded-[28px] p-5 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">{side}</div>
    </div>
  );
}
