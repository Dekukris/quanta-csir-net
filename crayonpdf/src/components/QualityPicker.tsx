import { QUALITY_LABELS } from '../lib/quality';
import type { Quality } from '../lib/types';
import { Choices } from './ui';

const PICTURE_HINTS: Record<Quality, string> = {
  low: 'Smallest file. Pictures lose visible detail.',
  medium: 'Good for sharing on screen.',
  high: 'Good for printing.',
  original: 'Nothing is reduced.',
};

export function QualityPicker({ value, onChange, legend = 'Quality', hint }: {
  value: Quality | null;
  onChange: (value: Quality) => void;
  legend?: string;
  /** Replaces the standard explanation. */
  hint?: string;
}) {
  return (
    <div>
      <Choices legend={legend} value={value} onChange={onChange} options={QUALITY_LABELS} compact />
      <p className="mt-2 text-sm text-muted">{hint ?? (value ? PICTURE_HINTS[value] : 'Your own settings.')}</p>
    </div>
  );
}
