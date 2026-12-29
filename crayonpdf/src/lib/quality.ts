import type { Dpi, Quality } from './types';

export const QUALITY_LABELS: { value: Quality; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'original', label: 'Original' },
];

export interface ImageSettings {
  dpi: number;
  /** 0-1 */
  quality: number;
}

/** How pictures inside a PDF are reduced. null leaves them alone. */
export const PDF_IMAGES: Record<Quality, ImageSettings | null> = {
  low: { dpi: 96, quality: 0.4 },
  medium: { dpi: 150, quality: 0.62 },
  high: { dpi: 220, quality: 0.8 },
  original: null,
};

export const SCAN: Record<Quality, ImageSettings> = {
  low: { dpi: 100, quality: 0.5 },
  medium: { dpi: 150, quality: 0.7 },
  high: { dpi: 220, quality: 0.85 },
  original: { dpi: 300, quality: 0.95 },
};

/** Encoder quality when resizing or converting an image. */
export const IMAGE: Record<Quality, number> = { low: 0.45, medium: 0.7, high: 0.85, original: 0.95 };

/** Presets for the tools that also have a DPI choice and a slider. */
export const EXPORT: Record<Quality, { dpi: Dpi; quality: number }> = {
  low: { dpi: 72, quality: 45 },
  medium: { dpi: 150, quality: 70 },
  high: { dpi: 150, quality: 85 },
  original: { dpi: 300, quality: 100 },
};
export const matchExport = (dpi: Dpi, quality: number) =>
  (Object.keys(EXPORT) as Quality[]).find((q) => EXPORT[q].dpi === dpi && EXPORT[q].quality === quality) ?? null;
