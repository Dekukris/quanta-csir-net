import type { Dpi } from '../lib/types';

export const DPI_OPTIONS: { value: Dpi; label: string }[] = [
  { value: 72, label: '72' },
  { value: 150, label: '150' },
  { value: 300, label: '300' },
];
export const DPI_HINT: Record<Dpi, string> = {
  72: 'Good for screens. Smallest files.',
  150: 'Good for sharing and everyday printing.',
  300: 'Print quality. Largest files.',
};
export const formatQuality = (q: number) => `${q}%`;
