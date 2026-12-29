/** A tick that draws itself. With reduced motion it's simply there. */
export function Tick({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`tick shrink-0 ${className}`} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="16" cy="16" r="16" className="fill-primary" />
      <path d="m9 16.5 5 5L23.500 11" pathLength="1" className="stroke-on-primary" strokeWidth="3" />
    </svg>
  );
}
